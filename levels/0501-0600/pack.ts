// Пачка уровней одним файлом: грузится, когда игрок до неё дошёл (src/data/levels.ts).
export default import.meta.glob('./*.json', { eager: true, import: 'default' });
