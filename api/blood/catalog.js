// Fichier de diagnostic temporaire : route fixe (non dynamique) à la même
// URL que celle qui échoue (/api/blood/catalog), pour déterminer si le
// problème vient du routage dynamique catch-all ou d'autre chose.
export default function handler(req, res) {
  res.status(200).json({ debug: 'fixed-route-works', path: req.url });
}
