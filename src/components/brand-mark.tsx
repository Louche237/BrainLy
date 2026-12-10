import Image from 'next/image';

export function BrandMark({ className }: { className: string }) {
  return (
    <Image
      src="/icons/icon-192x192.png"
      alt=""
      width={192}
      height={192}
      sizes="48px"
      className={className}
    />
  );
}
