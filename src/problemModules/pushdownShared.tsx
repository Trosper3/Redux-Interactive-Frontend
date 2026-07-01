import React from 'react';
import { Box } from '@mui/material';

export const Grid = ({ container, children, spacing = 0, xs, sm, md, sx, ...rest }: any) => {
  const itemStyles = container
    ? {}
    : {
        gridColumn: {
          xs: xs ? `span ${Math.min(12, xs)}` : 'span 12',
          sm: sm ? `span ${Math.min(12, sm)}` : undefined,
          md: md ? `span ${Math.min(12, md)}` : undefined,
        },
      };

  return (
    <Box
      {...rest}
      sx={{
        display: container ? 'grid' : undefined,
        gridTemplateColumns: container ? 'repeat(12, minmax(0, 1fr))' : undefined,
        gap: container ? spacing : undefined,
        ...itemStyles,
        ...sx,
      }}
    >
      {children}
    </Box>
  );
};

export type PdaTransition = {
  source: string;
  input: string;
  pop: string;
  target: string;
  push: string;
};

export type PdaStep = PdaTransition & {
  stackBefore: string[];
  stackAfter: string[];
  consumedInput: boolean;
};

export const normalizePdaSymbol = (symbol: string) => {
  const trimmed = symbol.trim();
  if (trimmed === '' || trimmed === 'ε' || trimmed.toLowerCase() === 'epsilon' || trimmed.toLowerCase() === 'eps') {
    return 'ε';
  }
  return trimmed;
};

export const parsePdaTransition = (line: string) => {
  const [left, right] = line.split('->').map(part => part.trim());
  if (!left || !right) return null;

  const [source, input, pop] = left.split(',').map(part => part.trim());
  if (!source || !input || !pop) return null;

  const [target, pushRaw] = right.split(',').map(part => part.trim());
  if (!target) return null;

  return {
    source,
    input: normalizePdaSymbol(input),
    pop: normalizePdaSymbol(pop),
    target,
    push: normalizePdaSymbol(pushRaw ?? 'ε'),
  } satisfies PdaTransition;
};

export const formatPdaStep = (step: { source: string; input: string; pop: string; target: string; push: string }) => {
  return `${step.source} -${step.input},${step.pop}/${step.push}-> ${step.target}`;
};

export const stackToString = (stack: string[]) => (stack.length ? stack.slice().reverse().join(' ') : '∅');

export const pushStack = (stack: string[], push: string) => {
  const nextStack = [...stack];
  if (push !== 'ε') {
    for (const symbol of [...push].reverse()) {
      nextStack.push(symbol);
    }
  }
  return nextStack;
};

export const popStack = (stack: string[]) => {
  const nextStack = [...stack];
  const popped = nextStack.pop();
  return { nextStack, popped };
};

export const pdaConfigKey = (state: string, inputIndex: number, stack: string[]) => {
  return `${state}|${inputIndex}|${stack.join('')}`;
};
