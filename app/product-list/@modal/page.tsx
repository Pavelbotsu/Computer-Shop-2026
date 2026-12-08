// Empty @modal slot for /product-list. default.tsx covers only hard navigations; on a soft
// navigation (e.g. clicking "Katalog" while the modal is open) the slot would otherwise keep
// showing the modal, so a matching page that renders nothing closes it.
export default function ModalEmpty() {
  return null;
}
