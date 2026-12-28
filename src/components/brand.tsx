import Link from 'next/link';

export function Brand({ number }: { number?: string }) {
  return (
    <Link className="brand" href="/" aria-label="Архив Белмонда">
      <svg
        aria-hidden
        viewBox="0 0 28 30"
        width="24"
        height="26"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      >
        <path d="M2 2h24v10q0 10-12 16Q2 22 2 12ZM14 2v26M14 9h12" />
      </svg>
      <span>Белмонд</span>
      {number && <small>/　{number}</small>}
    </Link>
  );
}
