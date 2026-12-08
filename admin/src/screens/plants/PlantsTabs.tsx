import { NavLink } from 'react-router';
import { cx } from '../../ui';

/** Catalogue | What gardeners grow | Reference, above the plant screens. */
export function PlantsTabs() {
  const tab = ({ isActive }: { isActive: boolean }) =>
    cx('rounded-full px-4 py-2 font-label text-sm', isActive ? 'bg-primary text-on-primary font-bold' : 'bg-surface-container text-on-surface');
  return (
    <div className="flex flex-wrap gap-2">
      <NavLink to="/plants" end className={tab}>
        Catalogue
      </NavLink>
      <NavLink to="/plants/growing" className={tab}>
        What gardeners grow
      </NavLink>
      <NavLink to="/plants/reference" className={tab}>
        Reference
      </NavLink>
    </div>
  );
}
