interface CacaoEmblemProps {
  className?: string;
}

export function CacaoEmblem({ className = 'h-7 w-7' }: CacaoEmblemProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="18" cy="18" r="16.5" stroke="#d6b25e" strokeWidth="1.25" />
      <path
        d="M18 6.5C13 9.8 10.2 14.3 10.2 18.8C10.2 23.6 13.5 27.6 18 29.8C22.5 27.6 25.8 23.6 25.8 18.8C25.8 14.3 23 9.8 18 6.5Z"
        stroke="#d6b25e"
        strokeWidth="1.4"
        fill="#0f3b29"
      />
      <path d="M18 7.5V28.8" stroke="#d6b25e" strokeWidth="1.1" />
      <path
        d="M13.5 13.5C15.4 14.6 16.8 15 18 15C19.2 15 20.6 14.6 22.5 13.5"
        stroke="#d6b25e"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M12.5 19.2C14.8 20.2 16.5 20.6 18 20.6C19.5 20.6 21.2 20.2 23.5 19.2"
        stroke="#d6b25e"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M14 24.4C15.6 25.2 16.8 25.5 18 25.5C19.2 25.5 20.4 25.2 22 24.4"
        stroke="#d6b25e"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}
