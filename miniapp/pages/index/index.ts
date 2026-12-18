import { request } from '../../utils/api';
import { formatPrice, modeLabels, ratingText } from '../../utils/format';

interface MiniKitchen {
  id: string;
  slug: string;
  title: string;
  area: string;
  activity: string;
  intro: string;
  priceFen: number;
  unit: string;
  capacity: number | null;
  modes: string[];
  photos: string[];
  categoryPhotos: Record<string, string>;
  rating: { count: number; score: string | null };
}

interface KitchenListResponse {
  items: MiniKitchen[];
  total: number;
  page: number;
  pageSize: number;
  more: boolean;
}

Page({
  data: {
    items: [] as any[],
    page: 1,
    total: 0,
    more: false,
    loading: true,
    error: '',
    q: '',
  },

  onLoad() {
    this.load(true);
  },

  onPullDownRefresh() {
    this.load(true).then(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.more && !this.data.loading) this.load(false);
  },

  onSearchInput(e: any) {
    this.setData({ q: e.detail.value });
  },

  onSearch() {
    this.load(true);
  },

  async load(reset: boolean) {
    const page = reset ? 1 : this.data.page + 1;
    this.setData({ loading: true, error: '' });
    try {
      const query = '?page=' + page + (this.data.q.trim() ? '&q=' + encodeURIComponent(this.data.q.trim()) : '');
      const result = await request<KitchenListResponse>('/api/mini/v1/kitchens' + query);
      const mapped = result.items.map(item => ({
        ...item,
        cover: item.photos[0] || item.categoryPhotos.dish || item.categoryPhotos.kitchen || '',
        priceText: formatPrice(item.priceFen) + '/' + item.unit,
        ratingLabel: ratingText(item.rating),
        modesText: item.modes.map(mode => modeLabels[mode] || mode).join(' · '),
      }));
      this.setData({
        items: reset ? mapped : this.data.items.concat(mapped),
        page: result.page,
        total: result.total,
        more: result.more,
        loading: false,
      });
    } catch (error: any) {
      this.setData({ loading: false, error: error.message || '暂时无法加载厨房列表。' });
    }
  },

  openKitchen(e: any) {
    const slug = e.currentTarget.dataset.slug;
    wx.navigateTo({ url: '/pages/kitchen/kitchen?slug=' + encodeURIComponent(slug) });
  },

  openTrips() {
    wx.navigateTo({ url: '/pages/trips/trips' });
  },
});