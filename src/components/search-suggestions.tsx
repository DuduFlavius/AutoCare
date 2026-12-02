'use client';
import { useEffect, useId, useMemo, useRef, useState, type InputHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import { relevantResults, searchHighlight } from '@/lib/relevant-search';
import { useApplicationLanguage } from './application-locale';
import { useVisibleOverlay } from './use-visible-overlay';
import './search-suggestions.css';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'list'> & {
  value: string;
  onValue: (value: string) => void;
  onPick?: (value: string) => void;
  items: readonly string[];
  aliases?: (item: string) => string[];
  loading?: boolean;
};
export function SearchSuggestions({ value, onValue, onPick, items, aliases, loading, ...props }: Props) {
  const en = useApplicationLanguage() === 'en';
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const tapping = useRef(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const results = useMemo(() => relevantResults(items, value, item => [item, ...(aliases?.(item) ?? [])]).slice(0, 60), [items, value, aliases]);
  const position = useVisibleOverlay(field, open, { width: 220, height: 300 });
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      tapping.current = Boolean(menu.current?.contains(event.target as Node));
      if (!tapping.current && event.target !== field.current) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  function choose(item: string) {
    tapping.current = false;
    onValue(item);
    onPick?.(item);
    setActive(-1);
    setOpen(false);
  }

  return <>
    <span className="ac-suggestion-field">
      <input {...props} ref={field} value={value} role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? id : undefined} aria-activedescendant={open && results[active] ? id + '-' + active : undefined}
        autoComplete="off" onFocus={event => { props.onFocus?.(event); setOpen(true); }}
        onClick={event => { props.onClick?.(event); if (!open) setOpen(true); }}
        onBlur={event => { props.onBlur?.(event); if (!tapping.current) setOpen(false); }}
        onChange={event => { onValue(event.target.value); setActive(-1); setOpen(true); }}
        onKeyDown={event => {
          props.onKeyDown?.(event);
          if (event.defaultPrevented || event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && open) {
            event.preventDefault(); event.stopPropagation(); setOpen(false); return;
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault(); setOpen(true);
            if (!results.length) return;
            const next = active < 0 ? (event.key === 'ArrowDown' ? 0 : results.length - 1)
              : (active + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
            setActive(next);
            menu.current?.querySelectorAll('[role=option]')[next]?.scrollIntoView({ block: 'nearest' });
          } else if (event.key === 'Enter' && open) {
            event.preventDefault();
            if (results[active]) choose(results[active]);
            else setOpen(false);
          }
        }}/>
      <Search size={16} aria-hidden="true"/>
    </span>
    {open && position && position.maxHeight > 8 && createPortal(
      <div className="ac-suggestion-menu" style={position} ref={menu}>
        <div role="listbox" id={id} aria-label={en ? 'Suggestions' : 'Sugestii'} aria-busy={loading}>
          {results.map((item, index) => {
            const highlight = searchHighlight(item, value);
            return <div key={item} role="option" aria-selected={index === active} id={id + '-' + index}
              onMouseDown={event => event.preventDefault()}
              onClick={() => choose(item)}>
              {highlight ? <>{highlight[0]}<mark>{highlight[1]}</mark>{highlight[2]}</> : item}
            </div>;
          })}
        </div>
        {!results.length && <p role="status">{loading ? (en ? 'Looking up suggestions…' : 'Se caută sugestii…')
          : (en ? 'Keep typing to enter your own value.' : 'Poți introduce manual valoarea dorită.')}</p>}
      </div>, document.body)}
  </>;
}

export function ManualSuggestions({initial = '', ...props}: Omit<Props, 'value' | 'onValue'> & {initial?: string}) {
  const [value, setValue] = useState(initial);
  return <SearchSuggestions key={initial} {...props} value={value} onValue={setValue}/>;
}
