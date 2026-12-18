import { ensureLogin, request } from '../../utils/api';
import { formatPrice, formatSlot, modeLabels, photoKindLabels, ratingText, idempotencyKey } from '../../utils/format';

const PHOTO_KINDS = ['kitchen', 'surroundings', 'ingredients', 'cooking', 'dish'];

interface SlotItem {
  id: string;
  date: string;
  minute: number;
  remaining: number;
}

Page({
  data: {
    slug: '',
    loading: true,
    error: '',
    kitchen: null as any,
    photoKinds: [] as any[],
    reviewList: [] as any[],
    slots: [] as any[],
    slotPage: 1,
    slotsMore: false,
    slotsLoading: false,
    selectedSlotId: '',
    party: 1,
    mode: '',
    modes: [] as any[],
    submitting: false,
    notice: '',
    depositText: '提交后待主人确认，不在线收费。',
  },

  idemKey: '',

  onLoad(options: any) {
    const slug = decodeURIComponent(options.slug || '');
    this.setData({ slug });
    this.loadKitchen();
    this.loadSlots(true);
  },

  async loadKitchen() {
    this.setData({ loading: true, error: '' });
    try {
      const result = await request<{ kitchen: any }>(
        '/api/mini/v1/kitchens/' + encodeURIComponent(this.data.slug),
        { auth: false }
      );
      const kitchen = result.kitchen;
      const depositText = kitchen.deposit && kitchen.deposit.amountFen
        ? '需支付定金 ' + formatPrice(kitchen.deposit.amountFen) + '，主人未接受会原路退回。'
        : '提交后待主人确认，当前不收费。';
      const photoKinds = PHOTO_KINDS.filter(kind => !!kitchen.categoryPhotos[kind]).map(kind => ({
        id: kind,
        label: photoKindLabels[kind] || kind,
        photo: kitchen.categoryPhotos[kind],
      }));
      const modes = (kitchen.modes || []).map((mode: string) => ({ id: mode, label: modeLabels[mode] || mode }));
      const reviewList = (kitchen.reviews || []).map((review: any) => ({ ...review, stars: '★'.repeat(review.score) + '☆'.repeat(5 - review.score) }));
      this.setData({
        kitchen: {
          ...kitchen,
          priceText: formatPrice(kitchen.priceFen) + '/' + kitchen.unit,
          ratingLabel: ratingText(kitchen.rating),
          cover: kitchen.photos[0] || kitchen.categoryPhotos.dish || kitchen.categoryPhotos.kitchen || '',
          capacityText: kitchen.capacity ? '最多接待 ' + kitchen.capacity + ' 人' : '',
          depositText,
        },
        photoKinds,
        reviewList,
        modes,
        mode: modes.length ? modes[0].id : '',
        loading: false,
      });
    } catch (error: any) {
      this.setData({ loading: false, error: error.message || '暂时无法加载厨房详情。' });
    }
  },

  async loadSlots(reset: boolean) {
    if (this.data.slotsLoading) return;
    const page = reset ? 1 : this.data.slotPage + 1;
    this.setData({ slotsLoading: true });
    try {
      const result = await request<{ slots: SlotItem[]; more: boolean }>(
        '/api/mini/v1/slots?kitchen=' + encodeURIComponent(this.data.slug) + '&page=' + page,
        { auth: false }
      );
      const mapped = result.slots.map(slot => ({
        ...slot,
        text: formatSlot(slot.date, slot.minute),
        remainingText: slot.remaining > 0 ? '还可约 ' + slot.remaining + ' 人' : '已约满',
      }));
      this.setData({
        slots: reset ? mapped : this.data.slots.concat(mapped),
        slotPage: page,
        slotsMore: result.more,
        slotsLoading: false,
      });
    } catch (error: any) {
      this.setData({ slotsLoading: false, error: error.message || '暂时无法加载可约时段。' });
    }
  },

  loadMoreSlots() {
    if (this.data.slotsMore) this.loadSlots(false);
  },

  previewPhoto(e: any) {
    const current = e.currentTarget.dataset.src;
    const urls = (this.data.kitchen.photos || []).slice();
    if (current && urls.length) wx.previewImage({ current, urls });
  },

  chooseMode(e: any) {
    this.setData({ mode: e.currentTarget.dataset.id });
    this.idemKey = '';
  },

  chooseSlot(e: any) {
    const slot = this.data.slots.find((item: any) => item.id === e.currentTarget.dataset.id);
    if (!slot || slot.remaining <= 0) return;
    let party = this.data.party;
    if (party > slot.remaining) party = slot.remaining;
    this.setData({ selectedSlotId: slot.id, party });
    this.idemKey = '';
  },

  changeParty(e: any) {
    const delta = Number(e.currentTarget.dataset.delta);
    const slot = this.data.slots.find((item: any) => item.id === this.data.selectedSlotId);
    const kitchenCap = this.data.kitchen && this.data.kitchen.capacity ? this.data.kitchen.capacity : 50;
    const max = Math.max(1, Math.min(kitchenCap, slot ? slot.remaining : kitchenCap));
    const party = Math.min(max, Math.max(1, this.data.party + delta));
    this.setData({ party });
    this.idemKey = '';
  },

  async submitBooking() {
    if (this.data.submitting) return;
    const { kitchen, selectedSlotId, party, mode } = this.data;
    if (!kitchen) return;
    if (!selectedSlotId) {
      this.setData({ notice: '请先选择一个可约时段。' });
      return;
    }
    if (!mode) {
      this.setData({ notice: '请选择体验方式。' });
      return;
    }
    this.setData({ submitting: true, notice: '' });
    try {
      await ensureLogin();
      if (!this.idemKey) this.idemKey = idempotencyKey();
      const result = await request<{ booking: { id: string }; payment: { id: string } | null }>(
        '/api/mini/v1/bookings',
        {
          method: 'POST',
          auth: true,
          data: {
            kitchenId: kitchen.id,
            slotId: selectedSlotId,
            mode,
            party,
            idempotencyKey: this.idemKey,
          },
        }
      );
      this.idemKey = '';
      if (result.payment && result.payment.id) {
        wx.redirectTo({ url: '/pages/pay/pay?bookingId=' + encodeURIComponent(result.booking.id) });
      } else {
        wx.showToast({ title: '已提交，待主人确认', icon: 'success' });
        setTimeout(() => wx.redirectTo({ url: '/pages/trips/trips' }), 700);
      }
    } catch (error: any) {
      this.setData({ notice: error.message || '提交失败，请稍后重试。' });
    } finally {
      this.setData({ submitting: false });
    }
  },

  openTrips() {
    wx.navigateTo({ url: '/pages/trips/trips' });
  },
});