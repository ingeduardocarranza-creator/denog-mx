// Chapo animado. A quien pide menos movimiento en su equipo le sale quieto.
export default function Chapo({ pose, className }) {
  return (
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcSet={`/assets/chapo/chapo-${pose}.webp`} />
      <img className={className} src={`/assets/chapo/chapo-${pose}-anim.webp`} alt="" />
    </picture>
  );
}
