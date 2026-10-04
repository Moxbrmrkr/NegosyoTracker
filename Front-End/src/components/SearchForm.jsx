import React, { useId, useState } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import { DateInput } from './ui.jsx';
import { cleanText, dateError, validateSearch } from '../lib/validation.js';
export function SearchForm({ label, placeholder, onSearch }) {
  const [query, setQuery] = useState('');
  const [errors, setErrors] = useState({});
  const id = useId();
  function submit(event) {
    event.preventDefault();
    const next = validateSearch(query);
    setErrors(next);
    if (!Object.keys(next).length) onSearch(cleanText(query));
  }
  return (
    <div className="search-control">
      <form className="search-box" noValidate onSubmit={submit}>
        <Search size={18} />
        <input
          aria-label={label}
          placeholder={placeholder}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-invalid={!!errors.keyword}
          aria-describedby={errors.keyword ? id : undefined}
        />
        <button type="submit" className="icon-button" aria-label="Apply search">
          <ArrowRight size={18} />
        </button>
      </form>
      {errors.keyword && (
        <span className="field-error" role="alert" id={id}>
          {errors.keyword}
        </span>
      )}
    </div>
  );
}

export function DateFilterForm({ onApply }) {
  const [date, setDate] = useState('');
  const [error, setError] = useState('');
  const id = useId();
  function submit(event) {
    event.preventDefault();
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const next = date ? dateError(date, today) : '';
    setError(next);
    if (!next) onApply(date);
  }
  return (
    <div className="date-filter-control">
      <form className="date-filter-form" noValidate onSubmit={submit}>
        <DateInput
          aria-label="Filter by date"
          placeholder="All dates"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? id : undefined}
        />
        <button type="submit" className="icon-button" aria-label="Apply date filter">
          <ArrowRight size={18} />
        </button>
      </form>
      {error && (
        <span className="field-error" role="alert" id={id}>
          {error}
        </span>
      )}
    </div>
  );
}
