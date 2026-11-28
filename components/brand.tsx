import Image from 'next/image'

export default function Brand() {
  return <span className="brand">
    <Image className="brand-icon" src="/icon.svg" alt="" width={38} height={38} unoptimized/>
    <span>sul<span className="brand-moon">Moon</span></span>
  </span>
}
