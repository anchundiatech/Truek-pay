import { QRCodeSVG } from "qrcode.react";

export function QrCodeImage({ valor, titulo }: { valor: string; titulo: string }) {
  return (
    // Fondo blanco: algunos lectores fallan sin contraste.
    <div className="mx-auto mt-4 w-fit max-w-full rounded-xl bg-white p-4">
      <QRCodeSVG
        value={valor}
        size={220}
        title={titulo}
        className="h-auto max-w-full"
      />
    </div>
  );
}
