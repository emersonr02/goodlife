/** The Avida mark: the sun rising over the line of the day. */
export default function BrandMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" aria-hidden="true" className="brand-mark">
      <rect width="56" height="56" rx="15" fill="#FF6A3D" />
      <path d="M12 38 A16 16 0 0 1 44 38 Z" fill="#FFC53D" />
      <rect x="10" y="38" width="36" height="4" rx="2" fill="#2A1238" />
    </svg>
  );
}
