// Empty @modal slot for every deeper catalog URL (/product-list/7, ...) reached by a soft
// navigation from an open modal — e.g. a link in the "Polecane" panel. The intercepting route
// (.)[id]/image still wins for /product-list/<id>/image.
export default function ModalCatchAll() {
  return null;
}
