import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from './entities/order.entity';
import { Bundle } from '../catalog/entities/bundle.entity';
import { Payment } from '../payments/entities/payment.entity';
import { OrderStatus } from '../../common/constants/order-status.enum';

/**
 * Renders a printable HTML receipt for a paid order. Browsers can save the
 * result as PDF via the print dialog.
 *
 * Only PAID orders get a receipt; pending/refunded/cancelled return 404 so
 * customers are never confused with a "receipt" for something they didn't
 * actually receive.
 */
@Injectable()
export class ReceiptService {
  constructor(
    @InjectRepository(Order) private readonly orderRepo: Repository<Order>,
    @InjectRepository(Bundle) private readonly bundleRepo: Repository<Bundle>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
  ) {}

  async renderHtml(userId: string, orderId: string): Promise<string> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId, userId },
    });
    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found`);
    }
    if (order.status !== OrderStatus.PAID) {
      throw new NotFoundException(
        `No receipt available — order is in status ${order.status}`,
      );
    }

    const [bundle, payment] = await Promise.all([
      this.bundleRepo.findOne({ where: { id: order.bundleId } }),
      this.paymentRepo.findOne({ where: { orderId: order.id } }),
    ]);

    return this.template({
      orderReference: order.referenceCode,
      orderId: order.id,
      bundleName: bundle?.name ?? '—',
      dataVolume: bundle?.dataVolume ?? '—',
      validityDays: bundle?.validityDays ?? null,
      network: order.network,
      phoneNumber: order.phoneNumber,
      amount: order.amount,
      paymentMethod: payment ? 'Paystack' : 'Wallet',
      paymentReference: payment?.paystackReference ?? null,
      paidAt: order.updatedAt,
      createdAt: order.createdAt,
    });
  }

  private template(d: {
    orderReference: string;
    orderId: string;
    bundleName: string;
    dataVolume: string | null;
    validityDays: number | null;
    network: string;
    phoneNumber: string;
    amount: string;
    paymentMethod: string;
    paymentReference: string | null;
    paidAt: Date;
    createdAt: Date;
  }): string {
    const fmt = (date: Date) =>
      date.toLocaleString('en-GH', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Accra',
      });
    const esc = (s: string | number | null) =>
      String(s ?? '—')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Receipt ${esc(d.orderReference)}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
        Helvetica, Arial, sans-serif;
      max-width: 600px;
      margin: 2rem auto;
      padding: 1rem;
      color: #1a1a1a;
      background: #fafafa;
      line-height: 1.5;
    }
    .receipt {
      background: white;
      border: 1px solid #e0e0e0;
      border-radius: 8px;
      padding: 2rem;
    }
    h1 { font-size: 1.5rem; margin: 0 0 0.25rem; }
    .ref { color: #666; font-family: ui-monospace, "SF Mono", monospace; }
    .status {
      display: inline-block;
      padding: 0.2rem 0.6rem;
      background: #e6f7ed;
      color: #057a3b;
      border-radius: 12px;
      font-size: 0.85rem;
      font-weight: 600;
      margin: 1rem 0;
    }
    table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
    th, td {
      text-align: left;
      padding: 0.6rem 0;
      border-bottom: 1px solid #f0f0f0;
      vertical-align: top;
    }
    th { color: #666; font-weight: 500; width: 40%; }
    td { font-weight: 500; }
    .total { font-size: 1.2rem; font-weight: 700; }
    .footer {
      margin-top: 2rem;
      padding-top: 1rem;
      border-top: 1px dashed #ddd;
      color: #888;
      font-size: 0.85rem;
      text-align: center;
    }
    @media print {
      body { background: white; margin: 0; padding: 0; }
      .receipt { border: none; padding: 1.5rem; }
    }
  </style>
</head>
<body>
  <div class="receipt">
    <h1>Receipt</h1>
    <div class="ref">${esc(d.orderReference)}</div>
    <div class="status">PAID</div>

    <table>
      <tr><th>Bundle</th><td>${esc(d.bundleName)}</td></tr>
      <tr><th>Data volume</th><td>${esc(d.dataVolume)}</td></tr>
      ${
        d.validityDays
          ? `<tr><th>Validity</th><td>${esc(d.validityDays)} days</td></tr>`
          : ''
      }
      <tr><th>Network</th><td>${esc(d.network)}</td></tr>
      <tr><th>Recipient</th><td>${esc(d.phoneNumber)}</td></tr>
      <tr><th>Payment method</th><td>${esc(d.paymentMethod)}</td></tr>
      ${
        d.paymentReference
          ? `<tr><th>Payment reference</th><td class="ref">${esc(d.paymentReference)}</td></tr>`
          : ''
      }
      <tr><th>Ordered</th><td>${esc(fmt(d.createdAt))}</td></tr>
      <tr><th>Paid</th><td>${esc(fmt(d.paidAt))}</td></tr>
      <tr><th>Total</th><td class="total">GHS ${esc(d.amount)}</td></tr>
    </table>

    <div class="footer">
      Thank you for your purchase. Save this page (or print to PDF) for your records.<br/>
      Reference this receipt in any support request.
    </div>
  </div>
</body>
</html>`;
  }
}
