import {query} from './db.mjs';
import {HttpError} from './http.mjs';
import {statsRange} from './host-stats.mjs';

const localDay = "AT TIME ZONE 'Asia/Shanghai'";

export async function platformStats(actor,{from,to}={}){
  if(!actor)throw new HttpError(401,'请先登录。');
  if(actor.role!=='admin')throw new HttpError(403,'仅管理员可查看平台统计。');
  const range=statsRange(from,to);
  const params=[range.from,range.to];

  const [users,kitchens,bookings,payments,refunds,ledger]=await Promise.all([
    query(`SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE (created_at ${localDay})::date BETWEEN $1::date AND $2::date)::int AS added
      FROM users`,params),
    query(`SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE status='published')::int AS published,
        count(*) FILTER (WHERE status='submitted')::int AS pending_review,
        count(*) FILTER (WHERE (created_at ${localDay})::date BETWEEN $1::date AND $2::date)::int AS added
      FROM kitchens WHERE NOT is_demo`,params),
    query(`SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE status='pending')::int AS pending,
        count(*) FILTER (WHERE status='confirmed')::int AS confirmed,
        count(*) FILTER (WHERE status='completed')::int AS completed,
        count(*) FILTER (WHERE status='cancelled')::int AS cancelled,
        count(*) FILTER (WHERE status='rejected')::int AS rejected,
        count(*) FILTER (WHERE status='expired')::int AS expired,
        count(*) FILTER (WHERE paid_amount_fen>0)::int AS deposit_paid_bookings,
        COALESCE(sum(paid_amount_fen),0)::int AS paid_deposit_fen
      FROM bookings
      WHERE (created_at ${localDay})::date BETWEEN $1::date AND $2::date`,params),
    query(`SELECT
        COALESCE(sum(amount_fen) FILTER (
          WHERE status IN ('paid','partially_refunded','refunded')
            AND (paid_at ${localDay})::date BETWEEN $1::date AND $2::date
        ),0)::int AS gross_paid_fen,
        COALESCE(sum(refunded_fen) FILTER (
          WHERE (updated_at ${localDay})::date BETWEEN $1::date AND $2::date
        ),0)::int AS refunded_fen,
        COALESCE(sum(amount_fen-refunded_fen) FILTER (
          WHERE status IN ('paid','partially_refunded')
        ),0)::int AS held_fen,
        COALESCE(sum(platform_fee_fen) FILTER (
          WHERE settlement_status IN ('settleable','settled')
            AND (updated_at ${localDay})::date BETWEEN $1::date AND $2::date
        ),0)::int AS platform_fee_fen
      FROM payment_orders`,params),
    query(`SELECT COALESCE(sum(amount_fen),0)::int AS refunded_fen,count(*)::int AS count
      FROM payment_refunds
      WHERE (created_at ${localDay})::date BETWEEN $1::date AND $2::date`,params),
    query(`SELECT kind,COALESCE(sum(amount_fen),0)::int AS amount_fen
      FROM payment_ledger
      WHERE (created_at ${localDay})::date BETWEEN $1::date AND $2::date
      GROUP BY kind`,params),
  ]);

  const ledgerByKind=Object.fromEntries(ledger.rows.map(row=>[row.kind,row.amount_fen]));
  return {
    range,
    users:users.rows[0],
    kitchens:kitchens.rows[0],
    bookings:bookings.rows[0],
    payments:{
      grossPaidFen:payments.rows[0].gross_paid_fen,
      refundedFen:refunds.rows[0].refunded_fen,
      refundCount:refunds.rows[0].count,
      heldFen:payments.rows[0].held_fen,
      platformFeeFen:payments.rows[0].platform_fee_fen,
      cancellationFeeFen:ledgerByKind.cancellation_fee||0,
      ownerSettleableFen:ledgerByKind.owner_settled||0,
    },
  };
}
