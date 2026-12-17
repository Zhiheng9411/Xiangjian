const transitions = {
  pending: { confirmed:['reserve',true], rejected:['none',true], cancelled:['none',false] },
  confirmed: { completed:['none',true], cancelled:['release',false] },
};
export function calendarDate(value) {
  if (typeof value!=='string'||value.startsWith('0000')||!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value+'T00:00:00Z');
  return !Number.isNaN(+parsed) && parsed.toISOString().slice(0,10)===value;
}
export function bookingTransition(current,next,manager) {
  if (!Object.hasOwn(transitions,current)||!Object.hasOwn(transitions[current],next)) return null;
  const [effect,managerOnly]=transitions[current][next];
  return managerOnly&&!manager?null:effect;
}
export function publicSlot(row) {
  return {id:row.id,date:row.date,minute:row.start_minute,remaining:row.capacity-row.reserved};
}
