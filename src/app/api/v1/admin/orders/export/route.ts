import { ordersExportQuery } from '@/server/admin/input';
import { ordersCsv } from '@/server/checkout/admin';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

/** GET /api/v1/admin/orders/export?month=2026-12 — the month's paid orders, for a spreadsheet. */
export const GET = route<'moderator', undefined, typeof ordersExportQuery>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.dataExport, query: ordersExportQuery },
  async ({ query, audit }) => {
    const { csv, rows } = await ordersCsv(query.month);
    await audit({
      action: 'orders.export',
      targetType: 'Order',
      metadata: { month: query.month, rows },
    });
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="wiski-pedidos-${query.month}.csv"`,
        'cache-control': 'private, no-store',
      },
    });
  },
);
