import type {
  ReactNode,
  HTMLAttributes,
} from 'react';

import './Card.css';

interface CardProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  titulo?: string;
  descripcion?: string;
  acciones?: ReactNode;
  footer?: ReactNode;
}

export function Card({
  children,
  titulo,
  descripcion,
  acciones,
  footer,
  className = '',
  ...rest
}: CardProps) {
  return (
    <section
      {...rest}
      className={`ui-card ${className}`}
    >
      {(titulo || descripcion || acciones) && (
        <header className="ui-card-header">
          <div>
            {titulo && <h2>{titulo}</h2>}
            {descripcion && <p>{descripcion}</p>}
          </div>

          {acciones}
        </header>
      )}

      <div className="ui-card-body">
        {children}
      </div>

      {footer != null && (
        <footer className="ui-card-footer">
          {footer}
        </footer>
      )}
    </section>
  );
}