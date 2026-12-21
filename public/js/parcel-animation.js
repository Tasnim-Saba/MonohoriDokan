// The packing-and-shipping animation shown after a successful payment: box is closed, taped,
// labelled, loaded onto the truck, then the truck drives to the destination.
export function parcelScene() {
  return `
    <div class="parcel-anim" aria-hidden="true">
      <div class="parcel-scene">
        <span class="parcel-road"></span>
        <span class="parcel-pin"></span>
        <div class="parcel-box">
          <span class="parcel-flap left"></span>
          <span class="parcel-flap right"></span>
          <span class="parcel-tape v"></span>
          <span class="parcel-tape h"></span>
          <span class="parcel-label">LUMINA</span>
        </div>
        <div class="parcel-truck">
          <span class="truck-bed"></span>
          <span class="truck-cargo"></span>
          <span class="truck-cab"></span>
          <span class="truck-wheel back"></span>
          <span class="truck-wheel front"></span>
        </div>
      </div>
      <div class="parcel-captions">
        <p class="c1">Packing your order…</p>
        <p class="c2">Wrapping it up…</p>
        <p class="c3">Loading the truck…</p>
        <p class="c4">On the way to you…</p>
      </div>
    </div>`;
}