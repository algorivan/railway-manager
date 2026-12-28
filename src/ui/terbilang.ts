const SATUAN = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas',
];

const SKALA: ReadonlyArray<readonly [number, string]> = [
  [1_000_000_000_000, 'triliun'],
  [1_000_000_000, 'miliar'],
  [1_000_000, 'juta'],
  [1_000, 'ribu'],
];

/** Mengeja bilangan bulat dalam bahasa Indonesia, mis. 1.250 → "seribu dua ratus lima puluh" */
export function terbilang(value: number): string {
  const n = Math.round(Math.abs(value));
  if (n === 0) return 'nol';
  const parts: string[] = [];
  const spell = (x: number): void => {
    if (x === 0) return;
    if (x < 12) {
      parts.push(SATUAN[x]);
    } else if (x < 20) {
      parts.push(`${SATUAN[x - 10]} belas`);
    } else if (x < 100) {
      parts.push(`${SATUAN[Math.floor(x / 10)]} puluh`);
      spell(x % 10);
    } else if (x < 200) {
      parts.push('seratus');
      spell(x - 100);
    } else if (x < 1_000) {
      parts.push(`${SATUAN[Math.floor(x / 100)]} ratus`);
      spell(x % 100);
    } else if (x < 2_000) {
      parts.push('seribu');
      spell(x - 1_000);
    } else {
      const [size, name] = SKALA.find(([s]) => x >= s)!;
      spell(Math.floor(x / size));
      parts.push(name);
      spell(x % size);
    }
  };
  spell(n);
  return `${value < 0 ? 'minus ' : ''}${parts.join(' ')}`;
}
