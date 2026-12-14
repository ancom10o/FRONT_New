import type { User } from '../../types';

const words = (value: string) => value.trim().toLocaleLowerCase('vi').normalize('NFC').split(/\s+/);
const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

export function searchByName(users: User[], query: string): User[] {
  if (!query.trim()) return users;
  const terms = words(query).map(text => ({ text, accented: text !== fold(text) }));

  // Rank complete given names before matches elsewhere and partial words.
  return users.flatMap(user => {
    const name = words(user.full_name || user.name || '');
    let rank = Infinity;
    for (let start = 0; start <= name.length - terms.length; start++) {
      const matches = terms.every(({ text, accented }, index) => {
        const word = accented ? name[start + index] : fold(name[start + index]);
        return index === terms.length - 1 ? word.startsWith(text) : word === text;
      });
      if (!matches) continue;
      const end = start + terms.length;
      const last = terms[terms.length - 1];
      const complete = (last.accented ? name[end - 1] : fold(name[end - 1])) === last.text;
      const score = (complete ? 0 : 3) + (end === name.length ? (start === 0 ? 0 : 1) : 2);
      rank = Math.min(rank, score);
    }
    return Number.isFinite(rank) ? [{ user, rank }] : [];
  }).sort((a, b) => a.rank - b.rank).map(item => item.user);
}
