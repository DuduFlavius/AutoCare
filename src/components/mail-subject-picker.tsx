'use client';
import { useState } from 'react';
import { ArrowRight, Search, Star } from 'lucide-react';
import { mailSubjects, type MailSubject } from '@/lib/mail-subjects';
import { mailTopics } from '@/lib/mail-topics';
import { FilterSelect } from './filter-select';

const preferenceKey = 'autocare-mail-subjects';
const normal = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
type Preferences = { favorites: string[]; recent: string[] };

export function MailSubjectPicker({ language, disabled, onPick }: {
  language: 'ro' | 'en'; disabled: boolean; onPick: (subject: MailSubject) => void;
}) {
  const t = (ro: string, en: string) => language === 'en' ? en : ro;
  const [topic, setTopic] = useState('');
  const [query, setQuery] = useState('');
  const [collection, setCollection] = useState<'all' | 'favorites' | 'recent'>('all');
  const [page, setPage] = useState(0);
  const [preferences, setPreferences] = useState<Preferences>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(preferenceKey) ?? '{}');
      return { favorites: Array.isArray(value.favorites) ? value.favorites : [], recent: Array.isArray(value.recent) ? value.recent : [] };
    } catch { return { favorites: [], recent: [] }; }
  });
  const labels = new Map(mailTopics.map(item => [item.id as string, item[language]]));
  const results = mailSubjects.filter(item =>
    (!topic || topic === item.topic) &&
    (collection === 'all' || preferences[collection].includes(item.id)) &&
    normal([item.ro, item.en, labels.get(item.topic) ?? ''].join(' ')).includes(normal(query.trim())),
  );
  if (collection === 'recent') results.sort((a, b) => preferences.recent.indexOf(a.id) - preferences.recent.indexOf(b.id));
  const perPage = 6;
  const pages = Math.max(1, Math.ceil(results.length / perPage));
  const visiblePage = Math.min(page, pages - 1);

  function save(next: Preferences) {
    setPreferences(next);
    try { localStorage.setItem(preferenceKey, JSON.stringify(next)); } catch { /* Optional local preferences. */ }
  }

  return <section className="studio-subject-picker" aria-label={t('Bibliotecă de subiecte', 'Subject library')}>
    <header className="studio-section-heading">
      <div><h2>{t('Alege un subiect', 'Choose a subject')}</h2>
        <p>{t('Subiectul pregătește șablonul asociat în română și engleză.', 'A subject prepares the matching template in Romanian and English.')}</p>
      </div>
      <span className="studio-badge">{mailSubjects.length} {t('subiecte', 'subjects')}</span>
    </header>
    <div className="studio-subject-filters">
      <label>{t('Categorie', 'Category')}
        <FilterSelect value={topic} onChange={event => { setTopic(event.target.value); setPage(0); }}>
          <option value="">{t('Toate categoriile', 'All categories')}</option>
          {mailTopics.filter(item => mailSubjects.some(subject => subject.topic === item.id)).map(item =>
            <option key={item.id} value={item.id}>{item[language]}</option>)}
        </FilterSelect>
      </label>
      <label>{t('Caută subiecte', 'Search subjects')}
        <span className="studio-search"><Search size={16} aria-hidden="true"/>
          <input type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }}/>
        </span>
      </label>
    </div>
    <div className="studio-gallery-collections" role="group" aria-label={t('Colecție subiecte', 'Subject collection')}>
      {([
        ['all', t('Toate', 'All')], ['favorites', t('Favorite', 'Favourites')], ['recent', t('Recente', 'Recent')],
      ] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={collection === id}
        onClick={() => { setCollection(id); setPage(0); }}>{label}</button>)}
    </div>
    <p className="studio-gallery-count" role="status">{results.length} {t('rezultate', 'results')}</p>
    <ul className="studio-subject-results">
      {results.slice(visiblePage * perPage, (visiblePage + 1) * perPage).map(item => {
        const favorite = preferences.favorites.includes(item.id);
        return <li key={item.id}>
          <button type="button" className="studio-subject-select" disabled={disabled} onClick={() => {
            save({ ...preferences, recent: [item.id, ...preferences.recent.filter(id => id !== item.id)].slice(0, 20) });
            onPick(item);
          }}>
            <span><strong>{item[language]}</strong><small>{labels.get(item.topic)} · {item.tone === 'standard' ? t('Subiect', 'Subject') : t('Variantă editorială', 'Editorial option')}</small></span>
            <ArrowRight size={17} aria-hidden="true"/>
          </button>
          <button type="button" className="studio-subject-favorite" aria-pressed={favorite}
            aria-label={t('Favorit: ', 'Favourite: ') + item[language]}
            onClick={() => save({ ...preferences, favorites: favorite ? preferences.favorites.filter(id => id !== item.id) : [...preferences.favorites, item.id] })}>
            <Star size={16} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true"/>
          </button>
        </li>;
      })}
    </ul>
    {!results.length && <p>{t('Nu există subiecte pentru aceste filtre.', 'No subjects match these filters.')}</p>}
    {pages > 1 && <footer className="studio-pagination">
      <button type="button" disabled={!visiblePage} onClick={() => setPage(visiblePage - 1)}>{t('Înapoi', 'Previous')}</button>
      <span>{visiblePage + 1} / {pages}</span>
      <button type="button" disabled={visiblePage + 1 >= pages} onClick={() => setPage(visiblePage + 1)}>{t('Înainte', 'Next')}</button>
    </footer>}
  </section>;
}
