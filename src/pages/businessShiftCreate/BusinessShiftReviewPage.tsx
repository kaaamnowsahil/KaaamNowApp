import { useState, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { TermsCheckbox } from '@/components/shiftFlow';
import { CouponRow } from '@/components/coupon/CouponRow';
import { PrimaryButton, SecondaryButton } from '@/components/ui';
import { FONTS } from '@/constants/fonts';
import { ROUTES } from '@/constants/routes';
import { FormScreen } from '@/layout/FormScreen';
import { ApiError, errorMessage } from '@/services/api/apiClient';
import { meApi } from '@/services/api/meApi';
import { payInvoice } from '@/services/billing/billingApi';
import {
  couponErrorKey,
  isCouponRejected,
} from '@/services/promos/couponLogic';
import { useCouponSession } from '@/services/promos/useCouponSession';
import { fromMinor } from '@/services/shifts/shiftMappers';
import { shiftsApi, type ShiftCostEstimate } from '@/services/shifts/shiftsApi';
import { useLocalityPostingGate } from '@/services/shifts/useLocalityPostingGate';
import { useShiftAction } from '@/services/shifts/useShiftFlow';
import { termsApi } from '@/services/terms/termsApi';
import { useApiQuery } from '@/shared/hooks/useApiQuery';
import { useTheme } from '@/theme/ThemeProvider';
import type { AppScreenProps, BusinessShiftSlot } from '@/types';
import { formatRupees } from '@/utils/format';

import { CancellationPolicyCard } from './components/CancellationPolicyCard';
import { SHIFT_REVIEW_STRINGS as S } from './constants/shiftReviewStrings';
import {
  formatShiftTime,
  parseLocalDate,
  roundedHours,
  toBulkItems,
  uniqueDates,
} from './utils';

const rupees = (minor: number) => formatRupees(fromMinor(minor));

/** Estimates priced since tax was introduced also carry the tax line. */
type PricedEstimate = ShiftCostEstimate & {
  tax_label?: string;
  tax_percentage?: number;
  tax_minor?: number;
};

/**
 * Scheduled post: review, cost breakdown with promo, then pay the deposit.
 * - estimate: POST /business/shifts/estimate per shift
 * - post: POST /business/shifts/bulk (publish) then pay each deposit invoice
 */
export const BusinessShiftReviewPage: FC<
  AppScreenProps<typeof ROUTES.businessShiftReview>
> = ({ navigation, route }) => {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { draft } = route.params;
  const postingGate = useLocalityPostingGate(draft.latitude, draft.longitude);
  const profile = useApiQuery(() => meApi.profile(), []);
  const needsApproval =
    profile.data != null &&
    profile.data.business?.verification_status !== 'verified';
  const postingBlocked =
    needsApproval || (postingGate != null && !postingGate.allowed);
  const { busy, run } = useShiftAction();
  const [promoCode, setPromoCode] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [termsError, setTermsError] = useState('');
  const startCouponSession = useCouponSession(state => state.start);
  const [postError, setPostError] = useState('');
  const categories = useApiQuery(() => meApi.workCategories(), [i18n.language]);
  const categoryLabel = (slug: string) =>
    categories.data?.find(category => category.id === slug)?.label ?? slug;

  const priceShifts = (code: string): Promise<PricedEstimate[]> =>
    Promise.all(
      toBulkItems(draft).map(item =>
        shiftsApi.estimate({
          pricing_mode: item.pricing_mode,
          hourly_rate_minor: item.hourly_rate_minor,
          task_price_minor: item.task_price_minor,
          workers_required: item.workers_required,
          starts_at: item.starts_at,
          ends_at: item.ends_at ?? undefined,
          break_minutes: item.break_minutes,
          promo_code: code || undefined,
        }),
      ),
    );
  const estimates = useApiQuery(() => priceShifts(promoCode), [promoCode]);
  const total = (estimates.data ?? []).reduce(
    (sum, e) => sum + e.total_minor,
    0,
  );
  const saved = (estimates.data ?? []).reduce(
    (sum, e) => sum + (e.promo_discount_minor ?? 0),
    0,
  );

  const openCoupons = () => {
    const subtotals = (estimates.data ?? []).map(e => e.worker_subtotal_minor);
    startCouponSession({
      bookingType: 'shift',
      amountMinor: subtotals.length ? Math.min(...subtotals) : null,
      appliedCode: promoCode || null,
      apply: async code => {
        await priceShifts(code);
        setPromoCode(code);
      },
      remove: async () => setPromoCode(''),
    });
    navigation.navigate(ROUTES.applyCoupon);
  };

  const handlePostError = (error: unknown, termsRecorded: boolean) => {
    if (
      error instanceof ApiError &&
      error.code === 'terms_required' &&
      !termsRecorded
    ) {
      termsApi
        .accept('business')
        .then(() => post(true))
        .catch(acceptError =>
          setPostError(`${S.POST_FAILED}: ${errorMessage(acceptError)}`),
        );
    } else if (isCouponRejected(error)) {
      setPromoCode('');
      setPostError(`${t('coupons.removedTitle')}: ${t(couponErrorKey(error))}`);
    } else {
      setPostError(`${S.POST_FAILED}: ${errorMessage(error)}`);
    }
    return true;
  };

  const post = (termsRecorded = false) => {
    if (needsApproval) {
      setPostError(t('businessDashboard.needsApprovalHint'));
      return;
    }
    if (!acceptTerms) {
      setTermsError(t('businessShiftCreate.acceptTermsError'));
      return;
    }
    setPostError('');
    run(
      async () => {
        const created = await shiftsApi.createBulk({
          publish: true,
          promo_code: promoCode || undefined,
          shifts: toBulkItems(draft),
        });
        const unpaidInvoiceIds: string[] = [];
        for (const item of created.items) {
          if (!item.deposit_invoice_id) continue;
          try {
            await payInvoice(item.deposit_invoice_id);
          } catch {
            unpaidInvoiceIds.push(item.deposit_invoice_id);
          }
        }
        return unpaidInvoiceIds;
      },
      unpaidInvoiceIds =>
        navigation.replace(ROUTES.businessShiftPosted, {
          draft,
          unpaidInvoiceIds,
        }),
      S.POST_FAILED,
      error => handlePostError(error, termsRecorded),
    );
  };

  const formatDate = (date: string) =>
    new Intl.DateTimeFormat(i18n.language, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(parseLocalDate(date));

  const renderShift = (slot: BusinessShiftSlot, index: number) => {
    const estimate = estimates.data?.[index];
    return (
      <View
        key={`${slot.id ?? 'slot'}-${index}`}
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.details}>
          <Text style={[styles.role, { color: colors.text }]}>{slot.role}</Text>
          <Text style={[styles.detail, { color: colors.textMuted }]}>
            {categoryLabel(slot.category)}
          </Text>
          {slot.pricingMode === 'task' ? (
            <>
              <Text style={[styles.detail, { color: colors.textMuted }]}>
                {`${t('taskPricing.startsAt', {
                  time: formatShiftTime(slot.startTime, i18n.language),
                })} · ${t('taskPricing.fixedPrice')}`}
              </Text>
              <Text style={[styles.detail, { color: colors.textMuted }]}>
                {t('taskPricing.taskPaySummary', {
                  workers: Number(slot.workers),
                  price: formatRupees(Number(slot.taskPrice)),
                })}
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.detail, { color: colors.textMuted }]}>
                {`${formatShiftTime(
                  slot.startTime,
                  i18n.language,
                )} – ${formatShiftTime(slot.endTime, i18n.language)} · ${t(
                  'businessShiftCreate.hoursDuration',
                  {
                    hours: roundedHours(slot.startTime, slot.endTime),
                  },
                )}`}
              </Text>
              <Text style={[styles.detail, { color: colors.textMuted }]}>
                {t('businessShiftCreate.breakMinutesSummary', {
                  count: Number(slot.breakMinutes || 0),
                })}
              </Text>
              <Text style={[styles.detail, { color: colors.textMuted }]}>
                {t('businessShiftCreate.paySummary', {
                  workers: Number(slot.workers),
                  rate: formatRupees(Number(slot.hourlyRate)),
                })}
              </Text>
            </>
          )}
          <Text style={[styles.detail, { color: colors.textMuted }]}>
            {slot.responsibilities}
          </Text>
        </View>
        {estimate ? (
          <EstimateRows estimate={estimate} promoCode={promoCode} />
        ) : null}
      </View>
    );
  };

  const groups = uniqueDates(draft).map(date => ({
    date,
    slots: draft.schedules
      .filter(slot => slot.date === date)
      .map(slot => ({ slot, index: draft.schedules.indexOf(slot) })),
  }));

  return (
    <>
      <FormScreen
        busy={busy}
        onBack={navigation.goBack}
        title={t('businessApplicants.headerTitle')}
        subtitle={t('businessDashboard.scheduledStatus')}
        headerTag={t('businessApplicants.headerTag')}
        gap={14}
        testID="business-shift-review-page"
        actions={
          <View style={styles.actionBlock}>
            <TermsCheckbox
              checked={acceptTerms}
              onToggle={() => {
                setAcceptTerms(value => !value);
                setTermsError('');
              }}
              label={t('businessShiftCreate.termsAgree')}
              linkLabel={t('businessShiftCreate.termsLink')}
              onReadTerms={() => navigation.navigate(ROUTES.terms)}
              error={termsError}
              testID="business-shift-terms"
            />
            {needsApproval ? (
              <Text style={[styles.actionError, { color: colors.text }]}>
                {t('businessDashboard.needsApprovalHint')}
              </Text>
            ) : postingGate != null && !postingGate.allowed ? (
              <Text style={[styles.actionError, { color: colors.text }]}>
                {t(
                  postingGate.required_workers === 1
                    ? 'localityPosting.blockedOne'
                    : 'localityPosting.blockedMany',
                  {
                    count: postingGate.required_workers,
                    km: String(postingGate.radius_km),
                  },
                )}
              </Text>
            ) : null}
            {postError ? (
              <Text style={[styles.actionError, { color: colors.danger }]}>
                {postError}
              </Text>
            ) : null}
            <PrimaryButton
              label={
                needsApproval
                  ? t('businessDashboard.needsApproval')
                  : estimates.data
                    ? S.payAndPost(rupees(total))
                    : t('businessShiftCreate.postShift')
              }
              onPress={() => post()}
              disabled={busy || !estimates.data || postingBlocked}
              testID="business-shift-post"
            />
            <SecondaryButton
              label={t('businessShiftCreate.editShift')}
              onPress={navigation.goBack}
              disabled={busy}
              testID="business-shift-edit"
            />
          </View>
        }
      >
        <View style={styles.heading}>
          <Text style={[styles.overline, { color: colors.primary }]}>
            {t('businessDashboard.scheduledStatus')} ·{' '}
            {t('businessShiftCreate.draftStatus')}
          </Text>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            {t('businessShiftCreate.review')}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSubtle }]}>
            {[draft.schedules[0]?.role || draft.role, draft.location]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        {groups.map((group, index) => (
          <View key={`${group.date}-${index}`} style={styles.day}>
            <Text style={[styles.dayTitle, { color: colors.text }]}>
              {formatDate(group.date)}
            </Text>
            {group.slots.map(({ slot, index }) => renderShift(slot, index))}
          </View>
        ))}

        {estimates.error ? (
          <Text style={[styles.note, { color: colors.danger }]}>
            {`${S.ESTIMATE_FAILED}: ${estimates.error}`}
          </Text>
        ) : null}

        <CouponRow
          appliedCode={promoCode || null}
          savedMinor={saved}
          disabled={busy || !estimates.data}
          onOpen={openCoupons}
          onRemove={() => setPromoCode('')}
        />

        <View
          style={[
            styles.card,
            styles.totalCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.detail, { color: colors.textMuted }]}>
            {S.ESTIMATED_TOTAL}
          </Text>
          <Text style={[styles.totalValue, { color: colors.text }]}>
            {rupees(total)}
          </Text>
        </View>

        <CancellationPolicyCard
          onReadTerms={() => navigation.navigate(ROUTES.terms)}
        />

        <Text style={[styles.note, { color: colors.textSubtle }]}>
          {S.DEPOSIT_NOTE}
        </Text>
        <Text style={[styles.note, { color: colors.textSubtle }]}>
          {t('businessShiftCreate.reviewNote')}
        </Text>
      </FormScreen>
    </>
  );
};

const EstimateRows: FC<{ estimate: PricedEstimate; promoCode: string }> = ({
  estimate,
  promoCode,
}) => {
  const { colors } = useTheme();
  const discount = estimate.promo_discount_minor ?? 0;
  const gatewayCharge = estimate.gateway_fee_minor + (estimate.tax_minor ?? 0);
  return (
    <View style={[styles.estimate, { borderTopColor: colors.border }]}>
      <CostRow
        label={S.WORKERS_PAY}
        value={rupees(estimate.worker_subtotal_minor)}
      />
      <CostRow
        label={S.platformCommission(estimate.fee_percentage)}
        value={rupees(estimate.platform_fee_minor)}
      />
      {gatewayCharge > 0 ? (
        <CostRow label={S.gatewayFee} value={rupees(gatewayCharge)} />
      ) : null}
      {promoCode && discount > 0 ? (
        <CostRow
          label={S.promoDiscount(promoCode)}
          value={`−${rupees(discount)}`}
          tone="success"
        />
      ) : null}
      <CostRow
        label={S.SHIFT_TOTAL}
        value={rupees(estimate.total_minor)}
        isTotal
      />
    </View>
  );
};

const CostRow: FC<{
  label: string;
  value: string;
  tone?: 'success';
  isTotal?: boolean;
}> = ({ label, value, tone, isTotal }) => {
  const { colors } = useTheme();
  const valueColor = tone === 'success' ? colors.success : colors.text;
  return (
    <View style={styles.costRow}>
      <Text
        style={[
          isTotal ? styles.totalText : styles.costLabel,
          { color: isTotal ? colors.text : colors.textMuted },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          isTotal ? styles.totalText : styles.costValue,
          { color: valueColor },
        ]}
      >
        {value}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  actionBlock: { gap: 10 },
  actionError: { fontFamily: FONTS.semiBold, fontSize: 13, lineHeight: 18 },
  heading: { gap: 5 },
  overline: {
    fontFamily: FONTS.semiBold,
    fontSize: 9,
    lineHeight: 14,
    textTransform: 'uppercase',
  },
  title: { fontFamily: FONTS.bold, fontSize: 21, lineHeight: 28 },
  subtitle: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 18 },
  day: { gap: 10 },
  dayTitle: { fontFamily: FONTS.semiBold, fontSize: 15, lineHeight: 21 },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 10 },
  details: { gap: 4 },
  role: { fontFamily: FONTS.semiBold, fontSize: 15, lineHeight: 21 },
  detail: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 19 },
  estimate: { borderTopWidth: 1, paddingTop: 10, gap: 6 },
  costRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  costLabel: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 18,
  },
  costValue: { fontFamily: FONTS.semiBold, fontSize: 13, lineHeight: 18 },
  totalText: { fontFamily: FONTS.bold, fontSize: 14, lineHeight: 20 },
  totalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalValue: { fontFamily: FONTS.bold, fontSize: 16 },
  note: { fontFamily: FONTS.regular, fontSize: 11, lineHeight: 16 },
});
