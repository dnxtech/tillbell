import QRCode from "qrcode";
import { useEffect, useState } from "react";

export function Qr({ text, label }: { text: string; label: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(text, { width: 480, margin: 2 }).then(setSrc, () => setSrc(""));
  }, [text]);
  return (
    <figure>
      {src && <img src={src} alt={label} width={240} height={240} />}
      <figcaption>{label}</figcaption>
    </figure>
  );
}
