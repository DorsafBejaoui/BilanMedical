import pdfParse from 'pdf-parse/lib/pdf-parse.js';

// Texte contenu dans un PDF (vide si c'est un scan).
// La copie en Uint8Array est indispensable : avec un Buffer, pdf-parse rejette
// au hasard des PDF valides à partir de Node 24 (« bad XRef entry »).
export async function readPdfText(buffer) {
  const { text } = await pdfParse(new Uint8Array(buffer));
  return (text || '').trim();
}
