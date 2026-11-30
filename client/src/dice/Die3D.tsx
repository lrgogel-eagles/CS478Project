import { useEffect, useRef } from 'react';
import { facesFor, type DieFace } from './faces';

function DieCanvas({ face }: { face: DieFace }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    import('./render')
      .then(({ showDie }) => {
        if (!cancelled && canvas.current) stop = showDie(canvas.current, face);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      stop();
    };
  }, [face.model, face.value]);

  return <canvas ref={canvas} width="148" height="148" className="dice-canvas" aria-hidden="true" />;
}

export default function Die3D({ sides, value }: { sides: number; value: number }) {
  return (
    <>
      {facesFor(sides, value).map((face) => (
        <DieCanvas key={face.model} face={face} />
      ))}
    </>
  );
}
