import React from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import type { ProblemSpec } from '../problemData/problemSpec';

type ProblemMetadataHeaderProps = {
  spec?: ProblemSpec | null;
  fallbackTitle: string;
  fallbackDescription?: string;
  showTags?: boolean;
  showLearningGoals?: boolean;
  showExamples?: boolean;
  showNotes?: boolean;
  showComplexity?: boolean;
};

const sectionTitleStyles = {
  variant: 'subtitle2' as const,
  sx: { mb: 1, color: 'text.secondary' },
};

export const ProblemMetadataHeader: React.FC<ProblemMetadataHeaderProps> = ({
  spec,
  fallbackTitle,
  fallbackDescription,
  showTags = true,
  showLearningGoals = false,
  showExamples = false,
  showNotes = false,
  showComplexity = false,
}) => {
  const title = spec?.name ?? fallbackTitle;
  const description = spec?.details?.summary ?? spec?.description ?? fallbackDescription;
  const tags = spec?.tags ?? [];
  const details = spec?.details;

  return (
    <Box>
      <Typography variant="h5" color="primary.main" gutterBottom sx={{ fontWeight: 'bold' }}>
        {title}
      </Typography>

      {description && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {description}
        </Typography>
      )}

      {showTags && tags.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          {tags.map(tag => (
            <Chip key={tag} label={tag} size="small" variant="outlined" />
          ))}
        </Stack>
      )}

      {(showLearningGoals || showExamples || showNotes || showComplexity) && details && (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          {showLearningGoals && details.learningGoals && details.learningGoals.length > 0 && (
            <Box>
              <Typography {...sectionTitleStyles}>Learning Goals</Typography>
              <Box component="ul" sx={{ m: 0, pl: 2.5, color: 'text.secondary' }}>
                {details.learningGoals.map(goal => (
                  <li key={goal}>
                    <Typography variant="body2" color="text.secondary">
                      {goal}
                    </Typography>
                  </li>
                ))}
              </Box>
            </Box>
          )}

          {showExamples && details.examples && details.examples.length > 0 && (
            <Box>
              <Typography {...sectionTitleStyles}>Examples</Typography>
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {details.examples.map(example => (
                  <Chip key={example} label={example} size="small" color="primary" variant="outlined" />
                ))}
              </Stack>
            </Box>
          )}

          {showNotes && details.notes && details.notes.length > 0 && (
            <Box>
              <Typography {...sectionTitleStyles}>Notes</Typography>
              <Box component="ul" sx={{ m: 0, pl: 2.5, color: 'text.secondary' }}>
                {details.notes.map(note => (
                  <li key={note}>
                    <Typography variant="body2" color="text.secondary">
                      {note}
                    </Typography>
                  </li>
                ))}
              </Box>
            </Box>
          )}

          {showComplexity && details.complexity && (
            <Box>
              <Typography {...sectionTitleStyles}>Complexity Notes</Typography>
              <Box sx={{ display: 'grid', gap: 0.75 }}>
                {details.complexity.time && (
                  <Typography variant="body2" color="text.secondary">
                    <strong>Time:</strong> {details.complexity.time}
                  </Typography>
                )}
                {details.complexity.space && (
                  <Typography variant="body2" color="text.secondary">
                    <strong>Space:</strong> {details.complexity.space}
                  </Typography>
                )}
              </Box>
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
};
