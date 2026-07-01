import React, { createContext, useContext, useState } from 'react';

interface WaterCoordinationValue {
  hoveredFarmId: string | null;
  setHoveredFarmId: (id: string | null) => void;
}

const WaterCoordinationContext = createContext<WaterCoordinationValue>({
  hoveredFarmId: null,
  setHoveredFarmId: () => {},
});

export function WaterCoordinationProvider({ children }: { children: React.ReactNode }) {
  const [hoveredFarmId, setHoveredFarmId] = useState<string | null>(null);
  return (
    <WaterCoordinationContext.Provider value={{ hoveredFarmId, setHoveredFarmId }}>
      {children}
    </WaterCoordinationContext.Provider>
  );
}

export function useWaterCoordination(): WaterCoordinationValue {
  return useContext(WaterCoordinationContext);
}
