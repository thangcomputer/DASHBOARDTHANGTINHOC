import { brandScale } from '../../theme/tokens';
import React, { useCallback, useEffect, useState } from 'react';
import { fixedColor } from '../../theme/darkAdapt';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Check, Clock, Flame, Lock, Shield, X, Zap } from 'lucide-react-native';
import {
  DEFAULT_GIASUTINHOC24H_MASCOT_ID,
  GIASUTINHOC24H_MASCOTS,
  getGiaSuTinHoc24hMascotById,
  normalizeGiaSuTinHoc24hMascotId,
  normalizeOwnedGiaSuTinHoc24hMascotIds,
  type GiaSuTinHoc24hMascotItem,
} from '../../constants/giaSuTinHoc24hMascots';
import {
  XP_SHOP_BOOST_ITEMS,
  canAffordShopItem,
  formatBoostCountdown,
  getDoubleXpRemainingSeconds,
  type XpShopBoostItem,
} from '../../constants/xpShopBoosts';
import { dailyPracticeApi, type DpShopResponse } from '../../services/dailyPracticeApi';
import { setGiaSuTinHoc24hMascotState, useGiaSuTinHoc24hMascotState } from '../../utils/dewMascotStore';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';
import { GiaSuTinHoc24hMascotAvatar } from './GiaSuTinHoc24hMascotAvatar';

export function GiaSuTinHoc24hXPShopModal({
  visible,
  userId,
  onClose,
}: {
  visible: boolean;
  userId?: string;
  onClose: () => void;
}) {
  const localState = useGiaSuTinHoc24hMascotState(userId);
  const [shop, setShop] = useState<DpShopResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [doubleXpSec, setDoubleXpSec] = useState(0);
  const [confirmItem, setConfirmItem] = useState<GiaSuTinHoc24hMascotItem | null>(null);

  const loadShop = useCallback(async () => {
    setLoading(true);
    try {
      const data = await dailyPracticeApi.shop();
      setShop(data);
      setDoubleXpSec(getDoubleXpRemainingSeconds(data?.doubleXpUntil));
    } catch (err) {
      Alert.alert('Không tải được Cửa hàng XP', err instanceof Error ? err.message : 'Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      void loadShop();
    } else {
      setConfirmItem(null);
    }
  }, [visible, loadShop]);

  useEffect(() => {
    setDoubleXpSec(getDoubleXpRemainingSeconds(shop?.doubleXpUntil));
    if (!visible || !shop?.doubleXpUntil) return undefined;
    const timer = setInterval(() => {
      setDoubleXpSec(getDoubleXpRemainingSeconds(shop.doubleXpUntil));
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, shop?.doubleXpUntil]);

  const userXP = Math.max(0, Number(shop?.userXP ?? shop?.studyXpTotal) || 0);
  const streakFreezeCount = Math.max(0, Number(shop?.streakFreezeCount) || 0);
  const canRecoverStreak = Boolean(shop?.canRecoverStreak);
  const recoverableStreakDays = Math.max(0, Number(shop?.recoverableStreakDays) || 0);
  const ownedMascotIds = normalizeOwnedGiaSuTinHoc24hMascotIds(
    shop?.ownedMascotIds ?? shop?.ownedMascotAccessories ?? localState.ownedMascotIds,
  );
  const ownedSet = new Set(ownedMascotIds);
  const candidateEquipped = normalizeGiaSuTinHoc24hMascotId(
    shop?.equippedMascotId ?? shop?.equippedMascotAccessory ?? localState.equippedMascotId,
  );
  const equippedMascotId = ownedSet.has(candidateEquipped) ? candidateEquipped : DEFAULT_GIASUTINHOC24H_MASCOT_ID;

  const redeemBoost = async (item: XpShopBoostItem) => {
    if (busyId || !canAffordShopItem(userXP, item)) return;
    setBusyId(item.id);
    try {
      const data = await dailyPracticeApi.redeemShopItem(item.id);
      setShop(data);
      setDoubleXpSec(getDoubleXpRemainingSeconds(data?.doubleXpUntil));
      Alert.alert('Thành công', `Đã mở khóa ${item.name}`);
    } catch (err) {
      Alert.alert('Không thể đổi vật phẩm', err instanceof Error ? err.message : 'Vui lòng thử lại.');
    } finally {
      setBusyId('');
    }
  };

  const unlockMascot = async (item: GiaSuTinHoc24hMascotItem) => {
    if (busyId || item.isDefault || ownedSet.has(item.id) || userXP < item.xpCost) return;
    setBusyId(item.id);
    try {
      const data = await dailyPracticeApi.redeemShopItem(item.id);
      setShop(data);
      setGiaSuTinHoc24hMascotState(
        {
          ownedMascotIds: data.ownedMascotIds ?? data.ownedMascotAccessories ?? [...ownedMascotIds, item.id],
          equippedMascotId: data.equippedMascotId ?? data.equippedMascotAccessory ?? item.id,
        },
        userId,
      );
      setConfirmItem(null);
      Alert.alert('Thành công', `Đã mở khóa ${item.name}`);
    } catch (err) {
      Alert.alert('Không thể mở khóa', err instanceof Error ? err.message : 'Vui lòng thử lại.');
    } finally {
      setBusyId('');
    }
  };

  const equipMascot = async (itemId: string) => {
    const targetId = normalizeGiaSuTinHoc24hMascotId(itemId);
    if (busyId || !ownedSet.has(targetId) || equippedMascotId === targetId) return;
    const item = getGiaSuTinHoc24hMascotById(targetId);
    setBusyId(`equip:${targetId}`);
    try {
      const data = await dailyPracticeApi.equipMascotAccessory(targetId);
      setShop(data);
      setGiaSuTinHoc24hMascotState(
        {
          ownedMascotIds: data.ownedMascotIds ?? data.ownedMascotAccessories ?? ownedMascotIds,
          equippedMascotId: data.equippedMascotId ?? data.equippedMascotAccessory ?? targetId,
        },
        userId,
      );
      Alert.alert('Đã trang bị', `Đã trang bị ${item.name} cho Mascot!`);
    } catch (err) {
      Alert.alert('Không thể trang bị', err instanceof Error ? err.message : 'Vui lòng thử lại.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <DewGradientFill colors={['#FFFFFF', '#F8FAFC', '#FFFFFF']} direction="diagonal" borderRadius={28} />

          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <GiaSuTinHoc24hMascotAvatar size={52} mascotId={equippedMascotId} userId={userId} framed />
              <View style={styles.headerCopy}>
                <Text style={styles.title}>Cửa hàng Đổi XP</Text>
                <Text style={styles.subtitle}>Phụ kiện Mascot · Chỉ dùng XP học tập</Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng Cửa hàng Đổi XP"
            >
              <X size={18} color="#475569" />
            </Pressable>
          </View>

          <View style={styles.xpBar}>
            <View style={styles.xpBadge}>
              <Zap size={14} color={fixedColor('#78350F')} fill="#FDE047" />
              <Text style={styles.xpBadgeText}>{`${userXP.toLocaleString('vi-VN')} XP hiện có`}</Text>
            </View>
            <Text style={styles.ownedCountText}>
              {`Đã mở ${ownedMascotIds.length}/${GIASUTINHOC24H_MASCOTS.length} mẫu`}
            </Text>
          </View>

          {loading && !shop ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color="#0F172A" />
              <Text style={styles.loadingText}>Đang tải phụ kiện Mascot...</Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
              {/* Nhóm 1: VẬT PHẨM HỖ TRỢ HỌC TẬP */}
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeading}>VẬT PHẨM HỖ TRỢ HỌC TẬP</Text>
                <View style={styles.sectionBadgesRow}>
                  {streakFreezeCount > 0 ? (
                    <View style={styles.freezePill}>
                      <Shield size={12} color="#0369A1" strokeWidth={2} />
                      <Text style={styles.freezePillText}>{`${streakFreezeCount} Khiên`}</Text>
                    </View>
                  ) : null}
                  {doubleXpSec > 0 ? (
                    <View style={styles.doubleXpPill}>
                      <Clock size={12} color="#B45309" strokeWidth={2} />
                      <Text style={styles.doubleXpPillText}>{`×2 XP · ${formatBoostCountdown(doubleXpSec)}`}</Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {XP_SHOP_BOOST_ITEMS.map((item) => {
                const affordable = canAffordShopItem(userXP, item);
                const recoveryBlocked = item.id === 'streak_recovery' && !canRecoverStreak;
                const isBusy = busyId === item.id;
                const disabled = Boolean(busyId) || !affordable || recoveryBlocked;
                const accentColors = item.accent === 'amber'
                  ? { bg: '#FFFBEB', border: '#FDE68A', icon: '#D97706', variant: 'orange' as const }
                  : item.accent === 'emerald'
                    ? { bg: '#F8FAFC', border: '#E2E8F0', icon: '#334155', variant: 'primary' as const }
                    : { bg: '#F0F9FF', border: '#BAE6FD', icon: '#0284C7', variant: 'primary' as const };
                const descText = item.id === 'streak_recovery' && canRecoverStreak
                  ? `Cứu ngay chuỗi ${recoverableStreakDays} ngày vừa đứt`
                  : item.description;

                return (
                  <View key={item.id} style={styles.card}>
                    <View style={[styles.boostIconBox, { backgroundColor: accentColors.bg, borderColor: accentColors.border }]}>
                      {item.id === 'ice_shield' ? (
                        <Shield size={30} color={accentColors.icon} strokeWidth={2} />
                      ) : item.id === 'double_xp_15m' ? (
                        <Clock size={30} color={accentColors.icon} strokeWidth={2} />
                      ) : (
                        <Flame size={30} color={accentColors.icon} strokeWidth={2} />
                      )}
                    </View>

                    <View style={styles.cardBody}>
                      <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
                      <Text style={styles.itemCategory} numberOfLines={2}>{descText}</Text>

                      {item.id === 'ice_shield' && streakFreezeCount > 0 ? (
                        <Text style={styles.boostStatusSky}>{`Đang giữ: ${streakFreezeCount} khiên`}</Text>
                      ) : item.id === 'double_xp_15m' && doubleXpSec > 0 ? (
                        <Text style={styles.boostStatusAmber}>{`Đang bật · còn ${formatBoostCountdown(doubleXpSec)}`}</Text>
                      ) : item.id === 'streak_recovery' && !canRecoverStreak ? (
                        <Text style={styles.boostStatusSafe}>Chuỗi học đang an toàn</Text>
                      ) : null}

                      {affordable && !recoveryBlocked ? (
                        <DewButton
                          variant={accentColors.variant}
                          size="xs"
                          label={isBusy ? 'Đang xử lý...' : `Đổi · ${item.price} XP`}
                          disabled={disabled}
                          onPress={() => { void redeemBoost(item); }}
                        />
                      ) : (
                        <View style={styles.lockedBtn}>
                          <Lock size={12} color="#64748B" />
                          <Text style={styles.lockedBtnText} numberOfLines={1}>
                            {recoveryBlocked ? 'Chuỗi đang an toàn' : `Đổi · ${item.price} XP`}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}

              {/* Nhóm 2: PHỤ KIỆN MASCOT DEWSKILL */}
              <View style={[styles.sectionHeaderRow, { marginTop: 6 }]}>
                <Text style={styles.sectionHeading}>PHỤ KIỆN MASCOT GIASUTINHOC24H</Text>
                <Text style={styles.ownedCountText}>
                  {`${ownedMascotIds.length}/${GIASUTINHOC24H_MASCOTS.length} mẫu`}
                </Text>
              </View>

              {GIASUTINHOC24H_MASCOTS.map((item) => {
                const owned = ownedSet.has(item.id);
                const equipped = equippedMascotId === item.id;
                const affordable = userXP >= item.xpCost;
                const missingXp = Math.max(0, item.xpCost - userXP);
                const isBusy = busyId === item.id || busyId === `equip:${item.id}`;

                return (
                  <View
                    key={item.id}
                    style={[styles.card, equipped && styles.cardEquipped]}
                  >
                    <View style={styles.avatarBox}>
                      <Image source={item.source} style={styles.avatarImg} resizeMode="contain" />
                    </View>

                    <View style={styles.cardBody}>
                      <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
                      <Text style={styles.itemCategory}>{item.category}</Text>

                      {equipped ? (
                        <View style={styles.equippedPill}>
                          <Check size={14} color="#15803D" strokeWidth={2} />
                          <Text style={styles.equippedText} numberOfLines={1}>Đang dùng</Text>
                        </View>
                      ) : owned ? (
                        <DewButton
                          variant="primary"
                          size="xs"
                          label={isBusy ? 'Đang xử lý...' : 'Trang bị'}
                          disabled={Boolean(busyId)}
                          onPress={() => { void equipMascot(item.id); }}
                        />
                      ) : affordable ? (
                        <DewButton
                          variant="primary"
                          size="xs"
                          label={`Mở khóa · ${item.xpCost} XP`}
                          disabled={Boolean(busyId)}
                          onPress={() => setConfirmItem(item)}
                        />
                      ) : (
                        <View style={styles.lockedWrap}>
                          <View style={styles.lockedBtn}>
                            <Lock size={12} color="#64748B" />
                            <Text style={styles.lockedBtnText} numberOfLines={1}>{`${item.xpCost} XP`}</Text>
                          </View>
                          <Text style={styles.missingText}>
                            {`Cần thêm ${missingXp.toLocaleString('vi-VN')} XP`}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}

          {confirmItem ? (
            <View style={styles.confirmOverlay}>
              <View style={styles.confirmBox}>
                <View style={styles.confirmImgBox}>
                  <Image source={confirmItem.source} style={styles.confirmImg} resizeMode="contain" />
                </View>
                <Text style={styles.confirmTitle}>Xác nhận đổi XP</Text>
                <Text style={styles.confirmDesc}>
                  {`Dùng ${confirmItem.xpCost} XP để mở khóa "${confirmItem.name}" và trang bị ngay cho Mascot?`}
                </Text>
                <Text style={styles.confirmRemain}>
                  {`Còn lại sau khi đổi: ${Math.max(0, userXP - confirmItem.xpCost).toLocaleString('vi-VN')} XP`}
                </Text>
                <View style={styles.confirmActions}>
                  <View style={{ flex: 1 }}>
                    <DewButton
                      variant="white"
                      size="sm"
                      label="Hủy"
                      disabled={Boolean(busyId)}
                      onPress={() => setConfirmItem(null)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <DewButton
                      variant="primary"
                      size="sm"
                      label={busyId === confirmItem.id ? 'Đang đổi...' : `Xác nhận · ${confirmItem.xpCost} XP`}
                      disabled={Boolean(busyId)}
                      onPress={() => { void unlockMascot(confirmItem); }}
                    />
                  </View>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
    paddingTop: 48,
  },
  sheet: {
    flex: 1,
    maxHeight: '92%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
  subtitle: { fontSize: 11.5, fontWeight: '600', color: '#64748B', marginTop: 2 },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  xpBar: {
    marginTop: 12,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  xpBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F59E0B',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  xpBadgeText: { fontSize: 12.5, fontWeight: '900', color: fixedColor('#451A03') },
  ownedCountText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  listContent: { gap: 12, paddingBottom: 24 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  sectionHeading: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.6,
    color: '#334155',
  },
  sectionBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  freezePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#E0F2FE',
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  freezePillText: { fontSize: 10.5, fontWeight: '800', color: '#0369A1' },
  doubleXpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  doubleXpPillText: { fontSize: 10.5, fontWeight: '800', color: '#B45309' },
  boostIconBox: {
    width: 78,
    height: 78,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boostStatusSky: { fontSize: 11, fontWeight: '800', color: '#0369A1' },
  boostStatusAmber: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  boostStatusSafe: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardEquipped: {
    borderColor: brandScale[600],
  },
  avatarBox: {
    width: 78,
    height: 78,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 74, height: 74 },
  cardBody: { flex: 1, minWidth: 0, gap: 6 },
  itemName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  itemCategory: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: -3 },
  equippedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  equippedText: { fontSize: 12, fontWeight: '800', color: '#15803D' },
  lockedWrap: { gap: 3 },
  lockedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  lockedBtnText: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  missingText: { fontSize: 10.5, fontWeight: '600', color: '#64748B', textAlign: 'center' },
  confirmOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  confirmBox: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  confirmImgBox: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmImg: { width: 88, height: 88 },
  confirmTitle: { fontSize: 17, fontWeight: '900', color: '#0F172A', marginTop: 4 },
  confirmDesc: { fontSize: 13, lineHeight: 19, color: '#475569', textAlign: 'center' },
  confirmRemain: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  confirmActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 8 },
});
