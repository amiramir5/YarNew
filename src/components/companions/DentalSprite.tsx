import React from 'react';
import type { StudyCompanionCollection } from '../../types';
import { dentalSprite, type DentalStageId } from '../../lib/studyCompanions';
import './companions.css';

interface DentalSpriteProps {
  collection: StudyCompanionCollection;
  stage: DentalStageId;
  alt?: string;
  className?: string;
}

export function DentalSprite({ collection, stage, alt = '', className = '' }: DentalSpriteProps) {
  const sprite = dentalSprite(collection, stage);
  return (
    <img
      src={`${import.meta.env.BASE_URL}companions/dental/${sprite.file}`}
      width={sprite.width}
      height={sprite.height}
      alt={alt}
      className={`dental-sprite ${className}`}
      draggable={false}
      decoding="async"
    />
  );
}
