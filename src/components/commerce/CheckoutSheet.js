// src/components/commerce/CheckoutSheet.js
// Bottom sheet around the shared payment flow. The amount shown is read from the server-created intent.
import { Sheet } from './ui';
import CommercePayFlow from './CommercePayFlow';

export default function CheckoutSheet({ intentId, title, onClose, onPaid }) {
  return (
    <Sheet open={!!intentId} onClose={onClose} title={title || 'Payment'}>
      {intentId && <CommercePayFlow key={intentId} intentId={intentId} title={title} onClose={onClose} onPaid={onPaid} />}
    </Sheet>
  );
}
