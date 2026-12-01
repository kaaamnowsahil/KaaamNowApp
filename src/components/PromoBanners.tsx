import { useEffect, useState, type FC } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { apiRequest } from '@/services/api/apiClient';
import { mediaUrl } from '@/services/api/meApi';
import { useTheme } from '@/theme/ThemeProvider';

type Banner = { id: string; title: string; message: string; link_url?: string | null; image_url?: string | null };
type Audience = 'worker' | 'business';

export const PromoBanners: FC<{ audience: Audience }> = ({ audience }) => {
  const { colors } = useTheme();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    apiRequest<Banner[]>('GET', '/content/banners', { query: { surface: audience } })
      .then(rows => {
        setBanners(rows);
        setIndex(0);
      })
      .catch(() => setBanners([]));
  }, [audience]);

  useEffect(() => {
    if (banners.length < 2) return undefined;
    const timer = setInterval(() => {
      setIndex(current => (current + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [banners.length]);

  if (!banners.length) return null;

  const banner = banners[Math.min(index, banners.length - 1)];
  const body = (
    <View style={[styles.banner, { backgroundColor: colors.fill, borderColor: colors.border }]}>
      {banner.image_url ? (
        <Image resizeMode="contain" source={{ uri: mediaUrl(banner.image_url) ?? undefined }} style={styles.image} />
      ) : null}
      <Text style={[styles.title, { color: colors.text }]}>{banner.title}</Text>
      <Text style={[styles.message, { color: colors.textSubtle }]}>{banner.message}</Text>
    </View>
  );

  return (
    <View style={styles.wrap}>
      {banner.link_url ? (
        <Pressable onPress={() => Linking.openURL(banner.link_url!)}>{body}</Pressable>
      ) : (
        body
      )}
      {banners.length > 1 ? (
        <View style={styles.dots}>
          {banners.map((item, dotIndex) => (
            <Pressable
              accessibilityLabel={`Slide ${dotIndex + 1} of ${banners.length}`}
              key={item.id}
              onPress={() => setIndex(dotIndex)}
              style={[
                styles.dot,
                { backgroundColor: dotIndex === index ? colors.primary : colors.border },
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  banner: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  image: { width: '100%', height: 80, borderRadius: 10, marginBottom: 8 },
  title: { fontSize: 15, fontWeight: '700' },
  message: { fontSize: 13, lineHeight: 18 },
});
