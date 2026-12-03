'use client';

import { Bell, CalendarDays, CarFront, ChevronRight, ClipboardCheck, Disc3, Files, Fuel, Gauge, Plus, Wallet, Wrench } from 'lucide-react';
import { useApplicationLanguage } from '../application-locale';
import { SignatureDialog } from '../signature-form';

const groups = [
  { title: ['Garaj și acte', 'Garage and documents'], items: [
    { id: 'vehicle', label: ['Adaugă vehicul', 'Add vehicle'], icon: CarFront },
    { id: 'document', label: ['Adaugă document', 'Add document'], icon: Files },
    { id: 'mileage', label: ['Adaugă kilometraj', 'Add mileage'], icon: Gauge },
  ] },
  { title: ['Costuri și alimentări', 'Costs and fuel'], items: [
    { id: 'expense', label: ['Adaugă cheltuială', 'Add expense'], icon: Wallet },
    { id: 'fuel', label: ['Adaugă alimentare', 'Add fuel fill'], icon: Fuel },
  ] },
  { title: ['Întreținere', 'Maintenance'], items: [
    { id: 'service', label: ['Adaugă intervenție', 'Add service work'], icon: Wrench },
    { id: 'inspection', label: ['Adaugă revizie', 'Add scheduled maintenance'], icon: ClipboardCheck },
    { id: 'tires', label: ['Adaugă anvelope', 'Add tires'], icon: Disc3 },
  ] },
  { title: ['Calendar', 'Calendar'], items: [
    { id: 'event', label: ['Adaugă eveniment', 'Add event'], icon: CalendarDays },
    { id: 'reminder', label: ['Adaugă reminder', 'Add reminder'], icon: Bell },
  ] },
] as const;

export type QuickAddAction = typeof groups[number]['items'][number]['id'];

export default function QuickAdd({hasVehicle, onClose, onAction}: {
  hasVehicle: boolean;
  onClose: () => void;
  onAction: (action: QuickAddAction) => void;
}) {
  const language = useApplicationLanguage() === 'en' ? 1 : 0;
  return <SignatureDialog title={language ? 'Quick add' : 'Adaugă'} icon={Plus} compact busy={false} onClose={onClose}>
    <div className="sf-body rg-quick-add">
      {!hasVehicle && <p role="status">{language ? 'Add a vehicle to unlock the other actions.' : 'Adaugă un vehicul pentru a activa celelalte opțiuni.'}</p>}
      {groups.map(group => <section key={group.title[0]}>
        <h3>{group.title[language]}</h3>
        <div className="rg-quick-actions">
          {group.items.map(({id, label, icon: Icon}) => <button key={id} type="button" disabled={!hasVehicle && id !== 'vehicle'} onClick={() => onAction(id)}>
            <span className="rg-quick-icon"><Icon size={20} aria-hidden="true"/></span>
            <span>{label[language]}</span><ChevronRight size={15} aria-hidden="true"/>
          </button>)}
        </div>
      </section>)}
    </div>
  </SignatureDialog>;
}
