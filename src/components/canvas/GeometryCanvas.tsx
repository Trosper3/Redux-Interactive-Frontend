import React, { useMemo } from 'react';
import { Box } from '@mui/material';
import type { CanvasProps } from './canvasRegistry';

interface Point {
  id: string;
  x: number;
  y: number;
  label?: string;
}

interface Edge {
  source: string;
  target: string;
  label?: string;
  kind?: string;
}

/**
 * GeometryCanvas - Renders geometric visualizations (TSP tours, Convex Hull, Clique graphs).
 * Supports point clouds, edges, and dynamic highlighting.
 */
export const GeometryCanvas: React.FC<CanvasProps> = ({
  stepFrame,
  problemId,
  width = '100%',
  height = '100%',
}) => {
  const { viewBox, points, edges, hullPoints, candidateEdge, highlights, graphNodes, graphMode } = useMemo(() => {
    if (!stepFrame?.state) {
      return {
        viewBox: '0 0 400 400',
        points: [],
        edges: [],
        hullPoints: [] as Point[],
        candidateEdge: null as [string, string] | null,
        highlights: { elements: [], connections: [] },
        graphNodes: [] as Array<{ id: string; x: number; y: number; radius: number }>,
        graphMode: false,
      };
    }

    const state = stepFrame.state as any;
    const rawPointList: Point[] = Array.isArray(state.points) ? state.points : [];
    const rawVertexList = Array.isArray(state.vertices)
      ? state.vertices.map((vertex: any) => ({
          id: String(vertex.id),
          x: Number(vertex.x),
          y: Number(vertex.y),
          label: String(vertex.literal ?? vertex.label ?? vertex.id),
        }))
      : [];
    const pointList: Point[] = rawPointList.length > 0 ? rawPointList : rawVertexList;
    const edgeList: Edge[] = state.edges || [];
    const hullIds: string[] = state.hull || [];
    const nodeIds: string[] = state.nodes || [];
    const pointMap = new Map(pointList.map(point => [point.id, point] as const));
    const derivedHullPoints = hullIds.map(id => pointMap.get(id)).filter((point): point is Point => Boolean(point));
    const derivedCandidateEdge: [string, string] | null = Array.isArray(state.candidateEdge) && state.candidateEdge.length >= 2
      ? [String(state.candidateEdge[0]), String(state.candidateEdge[1])]
      : Array.isArray(state.activeEdge) && state.activeEdge.length >= 2
        ? [String(state.activeEdge[0]), String(state.activeEdge[1])]
        : Array.isArray(state.tangentEdge) && state.tangentEdge.length >= 2
          ? [String(state.tangentEdge[0]), String(state.tangentEdge[1])]
          : null;
    const highlightedElements = stepFrame.highlights?.elements || [];
    const highlightedConnections = stepFrame.highlights?.connections || [];

    const hasGraphNodes = pointList.length === 0 && nodeIds.length > 0;
    if (hasGraphNodes) {
      const center = 360;
      const radius = 230;
      const graphNodes = nodeIds.map((id, index) => {
        const angle = (index / Math.max(1, nodeIds.length)) * Math.PI * 2 - Math.PI / 2;
        return {
          id,
          x: center + radius * Math.cos(angle),
          y: center + radius * Math.sin(angle),
          radius: 20,
        };
      });

      return {
        viewBox: '0 0 720 720',
        points: [],
        edges: edgeList,
        hullPoints: [],
        candidateEdge: derivedCandidateEdge,
        highlights: { elements: highlightedElements, connections: highlightedConnections },
        graphNodes,
        graphMode: true,
      };
    }

    // Calculate dynamic viewbox based on points
    if (pointList.length === 0) {
      return {
        viewBox: '0 0 400 400',
        points: [],
        edges: [],
        hullPoints: [],
        candidateEdge: derivedCandidateEdge,
        highlights: { elements: highlightedElements, connections: highlightedConnections },
        graphNodes: [] as Array<{ id: string; x: number; y: number; radius: number }>,
        graphMode: false,
      };
    }

    const minX = Math.min(...pointList.map(p => p.x), 0);
    const minY = Math.min(...pointList.map(p => p.y), 0);
    const maxX = Math.max(...pointList.map(p => p.x), 400);
    const maxY = Math.max(...pointList.map(p => p.y), 400);

    const padding = 40;
    const calcViewBox = `${minX - padding} ${minY - padding} ${maxX - minX + 2 * padding} ${maxY - minY + 2 * padding}`;

    return {
      viewBox: calcViewBox,
      points: pointList,
      edges: edgeList,
      hullPoints: derivedHullPoints,
      candidateEdge: derivedCandidateEdge,
      highlights: { elements: highlightedElements, connections: highlightedConnections },
      graphNodes: [] as Array<{ id: string; x: number; y: number; radius: number }>,
      graphMode: false,
    };
  }, [stepFrame?.state, stepFrame?.highlights]);

  if (points.length === 0 && !graphMode) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width,
          height,
          backgroundColor: '#0a0e27',
          borderRadius: '8px',
          color: '#888',
        }}
      >
        No geometry data to display
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width, height }}>
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block', width: '100%', height: '100%', maxWidth: '100%', maxHeight: '100%' }}
      >
        <defs>
          <marker id="arrow-geometry" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
            <polygon points="0 0, 10 3.5, 0 7" fill="#ff9800" />
          </marker>
          <marker id="arrow-geometry-highlight" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
            <polygon points="0 0, 10 3.5, 0 7" fill="#4caf50" />
          </marker>
        </defs>

        {graphMode && graphNodes.length > 0 && (() => {
          const activeNodeIds = new Set((stepFrame?.state as any)?.activeNodes || []);
          const activeEdges = (stepFrame?.state as any)?.activeEdges || [];
          const historicEdges = (stepFrame?.state as any)?.allActiveEdges || [];

          const matchesEdge = (edge: any, activeEdge: any) => {
            if (!activeEdge) return false;
            return (
              (edge.source === activeEdge.source && edge.target === activeEdge.target) ||
              (edge.source === activeEdge.target && edge.target === activeEdge.source)
            );
          };

          return (
            <g>
              {edges.map((edge, index) => {
                const isLiveActive = activeEdges.some((activeEdge: any) => matchesEdge(edge, activeEdge));
                const isHistoricalPath = historicEdges.some((historicEdge: any) => matchesEdge(edge, historicEdge));
                const sourceNode = graphNodes.find(node => node.id === edge.source);
                const targetNode = graphNodes.find(node => node.id === edge.target);
                if (!sourceNode || !targetNode) return null;

                return (
                  <line
                    key={`graph-edge-${index}`}
                    x1={sourceNode.x}
                    y1={sourceNode.y}
                    x2={targetNode.x}
                    y2={targetNode.y}
                    stroke={isLiveActive ? '#4caf50' : isHistoricalPath ? '#0288d1' : '#64748b'}
                    strokeWidth={isLiveActive ? 4 : isHistoricalPath ? 2.75 : 2}
                    opacity={isLiveActive || isHistoricalPath ? 0.95 : 0.55}
                    style={{ transition: 'stroke 0.3s, stroke-width 0.3s' }}
                  />
                );
              })}

              {graphNodes.map(node => {
                const isActive = activeNodeIds.has(node.id);
                const isHighlighted = highlights.elements.includes(node.id);
                const fillColor = isActive || isHighlighted ? '#1e1e1e' : '#111827';
                const strokeColor = isActive || isHighlighted ? '#4caf50' : '#fdd835';

                return (
                  <g key={`graph-node-${node.id}`}>
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isActive || isHighlighted ? 28 : 24}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={3}
                      style={{ transition: 'fill 0.3s, stroke 0.3s, r 0.3s' }}
                    />
                    <text
                      x={node.x}
                      y={node.y}
                      textAnchor="middle"
                      fontSize="14"
                      fill="#ffffff"
                      fontWeight="bold"
                      dominantBaseline="middle"
                    >
                      {node.id}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })()}

        {/* Hull overlay */}
        {hullPoints.length >= 3 && (
          <polygon
            points={hullPoints.map(point => `${point.x},${point.y}`).join(' ')}
            fill="#4caf50"
            fillOpacity={0.12}
            stroke="#4caf50"
            strokeWidth={2}
          />
        )}

        {/* Edges */}
        {edges.map((edge, i) => {
          const sourcePoint = points.find(p => p.id === edge.source);
          const targetPoint = points.find(p => p.id === edge.target);
          if (!sourcePoint || !targetPoint) return null;

          const isHighlighted = highlights.connections.some(
            conn =>
              (conn[0] === edge.source && conn[1] === edge.target) ||
              (conn[1] === edge.source && conn[0] === edge.target)
          );
          const isCandidateEdge = candidateEdge !== null && (
            (candidateEdge[0] === edge.source && candidateEdge[1] === edge.target) ||
            (candidateEdge[1] === edge.source && candidateEdge[0] === edge.target) ||
            edge.kind === 'candidate' ||
            edge.kind === 'tangent'
          );

          return (
            <g key={`edge-${i}`}>
              <line
                x1={sourcePoint.x}
                y1={sourcePoint.y}
                x2={targetPoint.x}
                y2={targetPoint.y}
                stroke={isHighlighted ? '#4caf50' : isCandidateEdge ? '#42a5f5' : '#ff9800'}
                strokeWidth={isHighlighted ? 3 : isCandidateEdge ? 2.5 : 2}
                strokeDasharray={isCandidateEdge && !isHighlighted ? '6 4' : undefined}
                style={{ transition: 'stroke 0.3s' }}
              />
              {edge.label && (
                <g transform={`translate(${(sourcePoint.x + targetPoint.x) / 2}, ${(sourcePoint.y + targetPoint.y) / 2})`}>
                  <rect x="-20" y="-10" width="40" height="20" rx="4" fill="#ffffff" opacity="0.9" />
                  <text
                    x="0"
                    y="0"
                    fill="#111827"
                    fontSize="11"
                    fontWeight="bold"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {edge.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Candidate edge overlay for step-by-step algorithms */}
        {candidateEdge && points.length > 0 && (() => {
          const sourcePoint = points.find(point => point.id === candidateEdge[0]);
          const targetPoint = points.find(point => point.id === candidateEdge[1]);

          if (!sourcePoint || !targetPoint) {
            return null;
          }

          return (
            <line
              x1={sourcePoint.x}
              y1={sourcePoint.y}
              x2={targetPoint.x}
              y2={targetPoint.y}
              stroke="#42a5f5"
              strokeWidth={2.5}
              strokeDasharray="8 4"
              opacity={0.9}
            />
          );
        })()}

        {/* Points */}
        {points.map(point => {
          const isHighlighted = highlights.elements.includes(point.id);
          const isTspPoint = problemId === 'tsp';
          const radius = isTspPoint ? (isHighlighted ? 14 : 10) : (isHighlighted ? 8 : 6);
          const fillColor = isHighlighted ? '#4caf50' : '#ff9800';

          return (
            <g key={`point-${point.id}`}>
              <circle
                cx={point.x}
                cy={point.y}
                r={radius}
                fill={fillColor}
                style={{ transition: 'fill 0.3s, r 0.3s' }}
              />
              {(point.label || point.id) && (
                <text
                  x={point.x}
                  y={isTspPoint ? point.y : point.y - 12}
                  fill="#e5e7eb"
                  fontSize={isTspPoint ? '10' : '12'}
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline={isTspPoint ? 'middle' : undefined}
                >
                  {point.label || point.id}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </Box>
  );
};
