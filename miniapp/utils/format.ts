export const statusLabels: Record<string, string> = {
  pending: '待主人确认',
  confirmed: '已确认',
  completed: '已完成',
  cancelled: '已取消',
  rejected: '未接受',
  expired: '已过期',
};

export const modeLabels: Record<string, string> = {
  meal: '预订菜品或搭伙',
  cooking: '共同做饭',
  discuss: '与主人协商',
};

export const paymentLabels: Record<string, string> = {
  none: '无需定金',
  due: '待支付定金',
  paid: '定金已托管',
  closed: '支付已关闭',
  refund_pending: '退款处理中',
  refunded: '定金已退款',
  partially_refunded: '部分退款',
};

export function countdown(deadline: string | null | undefined): string {
  if (!deadline) return '';
  const ms = Date.parse(deadline) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return '已超时';
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
}

export const photoKindLabels: Record<string, string> = {
  kitchen: '厨房',
  surroundings: '环境',
  ingredients: '食材',
  cooking: '烹饪过程',
  dish: '菜品',
};

export function slotClock(minute: number): string {
  return String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
}

export function formatSlot(date: string, minute: number): string {
  const [, month, day] = date.split('-');
  return Number(month) + '月' + Number(day) + '日 ' + slotClock(minute);
}

export function formatPrice(fen: number): string {
  const yuan = fen / 100;
  return '¥' + (Number.isInteger(yuan) ? String(yuan) : yuan.toFixed(2));
}

export function ratingText(rating: { count?: number; score?: string | null } | null | undefined): string {
  const raw = rating ? rating.count : 0;
  const count = typeof raw === 'number' && Number.isInteger(raw) && raw > 0 ? raw : 0;
  if (!count) return '暂无评价';
  return (rating && rating.score ? rating.score + ' · ' : '') + count + ' 条评价';
}

export function idempotencyKey(): string {
  return 'mp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}