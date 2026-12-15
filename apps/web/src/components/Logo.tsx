/** The Shutterspace aperture mark, traced from public/images/logo.png. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 1018 887"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path
        fill="#F57F20"
        fillRule="evenodd"
        d="M263 0h492a20 20 0 0 1 17 10l244 423a20 20 0 0 1 0 20L772 877a20 20 0 0 1-17 10H263a20 20 0 0 1-17-10L2 453a20 20 0 0 1 0-20L246 10a20 20 0 0 1 17-10Zm93 160a14 14 0 0 0-12 7L189 435a14 14 0 0 0 0 14l155 268a14 14 0 0 0 12 7h306a14 14 0 0 0 12-7l155-268a14 14 0 0 0 0-14L674 167a14 14 0 0 0-12-7Z"
      />
      <circle cx="509" cy="443" r="130" fill="#09ADA9" />
      <circle cx="945" cy="72" r="72" fill="#D9117F" />
    </svg>
  );
}
