import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

import BriefcaseIcon from '@/assets/icons/briefcase.svg';
import PhoneIcon from '@/assets/figma/phone.svg';
import { AddressPartsFields, SelectSheetField, IconField, PrimaryButton } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { FormScreen } from '@/layout/FormScreen';
import type { AppScreenProps } from '@/types';
import { formatLocalPhone } from '@/utils/phone';

import { AvatarPicker } from '@/pages/editProfile/components';
import { useBusinessEditProfile } from './hooks';

export const BusinessEditProfilePage: FC<
    AppScreenProps<typeof ROUTES.businessEditProfile>
> = ({ navigation }) => {
    const { t } = useTranslation();
    const form = useBusinessEditProfile(navigation.goBack);

    return (
        <FormScreen
            onBack={navigation.goBack}
            title={t('businessProfile.editBusinessProfile')}
            gap={16}
            isLoading={form.isLoading}
            busy={form.busy || form.isUploading || form.isLocating}
            testID="business-edit-profile-page"
            actions={
                <PrimaryButton
                    label={t('editProfile.save')}
                    disabled={!form.canSave}
                    onPress={form.save}
                    testID="business-edit-profile-save"
                />
            }
        >
            <AvatarPicker
                initials={form.initials}
                imageUri={form.photoUri}
                isUploading={form.isUploading}
                actionLabel={t('editProfile.changePhoto')}
                accessibilityLabel={t('editProfile.changePhotoA11y')}
                onPress={form.changePhoto}
            />
            <IconField
                label={t('businessSignup.businessNameLabel')}
                icon={BriefcaseIcon}
                value={form.form.businessName}
                onChangeText={form.setBusinessName}
                autoCapitalize="words"
                error={form.errors.businessName}
                testID="business-edit-name"
            />
            <IconField
                label={t('businessSignup.phoneLabel')}
                icon={PhoneIcon}
                prefix="+91"
                value={formatLocalPhone(form.phone)}
                editable={false}
                action={{ label: t('editProfile.verified'), tone: 'success' }}
                testID="business-edit-phone"
            />
            <AddressPartsFields
                parts={form.form}
                onPart={form.setPart}
                onLocate={form.locate}
                onManual={form.enterManually}
                locating={form.isLocating}
                error={form.addressError || form.errors.address || undefined}
                locateError={form.locateError || undefined}
                onOpenSettings={
                    form.permissionDenied ? form.openSettings : undefined
                }
            />
            <SelectSheetField
                multiple
                label={t('businessSignup.businessTypeLabel')}
                hint={form.errors.businessTypes || form.loadError || undefined}
                options={form.businessTypeOptions}
                selected={form.form.businessTypes}
                onToggle={form.toggleBusinessType}
            />
        </FormScreen>
    );
};