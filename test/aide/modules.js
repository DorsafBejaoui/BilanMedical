// Un exemple COMPLET et inventé par module. Un champ ajouté à un module doit
// être ajouté ici : les tests vérifient alors qu'il est bien enregistré.
export const MODULES = [
  {
    table: 'measurements',
    path: '/measurements',
    sample: { type: 'tension', value: 12.5, value2: 8, unit: 'cmHg', measured_at: '2026-01-02T08:00', notes: 'Note fictive' },
    change: { value: 13.1, notes: 'Note modifiée' },
  },
  {
    table: 'bilans',
    path: '/bilans',
    sample: { title: 'Bilan fictif', category: 'cardiologie', date: '2026-01-03', doctor: 'Dr Test', results: 'RAS', conclusion: 'Rien à signaler', notes: 'Note' },
    change: { conclusion: 'Conclusion modifiée' },
  },
  {
    table: 'appointments',
    path: '/appointments',
    sample: { title: 'Rendez-vous fictif', doctor: 'Dr Test', specialty: 'Dentiste', location: 'Ville', starts_at: '2099-01-04T10:00', status: 'a_venir', notes: 'Note' },
    change: { status: 'termine' },
  },
  {
    table: 'summaries',
    path: '/summaries',
    sample: { title: 'Résumé fictif', date: '2026-01-05', content: 'Contenu inventé', tags: 'un,deux' },
    change: { content: 'Contenu modifié' },
  },
  {
    table: 'medications',
    path: '/medications',
    sample: { theme: 'Autre', name: 'Médicament fictif', start_date: '2026-01-06', end_date: '2026-01-16', duration: '10 jours', duration_value: 10, duration_unit: 'jours', periodicity: '1 fois/jour', dosage: '1 mg', notes: 'Note' },
    change: { dosage: '2 mg' },
  },
  {
    table: 'radiology_reports',
    path: '/radiology',
    sample: { date: '2026-01-07', exam_type: 'Radio', body_part: 'Main', doctor: 'Dr Test', facility: 'Cabinet fictif', conclusion: 'Aspect normal', notes: 'Note', pdf_text: 'Texte inventé', filename: 'fictif.pdf' },
    change: { conclusion: 'Conclusion modifiée' },
  },
  {
    table: 'blood_tests',
    path: '/blood/tests',
    listOnly: true, // pas de lecture d'un seul rapport dans l'API
    sample: { date: '2026-01-08', lab: 'Labo fictif', doctor: 'Dr Test', notes: 'Note', results: [{ theme: 'Thyroïde', marker: 'TSH', value: 2.5, unit: 'mUI/L', ref_min: 0.4, ref_max: 4 }] },
    change: { lab: 'Autre labo', results: [{ theme: 'Thyroïde', marker: 'TSH', value: 3, unit: 'mUI/L', ref_min: null, ref_max: 4 }] },
    fullUpdate: true, // la modification attend le rapport entier, pas un seul champ
  },
];

// Tables liées à un profil mais testées à part dans donnees.test.js.
export const OTHER_PROFILE_TABLES = ['profile_activities', 'marker_references'];

// Ne garde de `row` que ce que contient `expected`, pour pouvoir comparer.
export function same(row, expected) {
  if (Array.isArray(expected)) return expected.map((e, i) => same(row?.[i], e));
  if (expected && typeof expected === 'object') {
    return Object.fromEntries(Object.keys(expected).map((k) => [k, same(row?.[k], expected[k])]));
  }
  return row;
}
