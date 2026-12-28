import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateContent } from './validate';
import { questions, chapters, caseSteps, questionsOfExam, exams } from './index';

const root = join(__dirname, '../..');

describe('contenu pédagogique', () => {
  it('passe la validation sémantique complète', () => {
    const qDir = join(root, 'content/questions');
    const questionFiles = Object.fromEntries(readdirSync(qDir).map((f) => [f, JSON.parse(readFileSync(join(qDir, f), 'utf8'))]));
    const lessonFiles = chapters.flatMap((c) => c.lessons.map((l) => l.file));
    const { errors } = validateContent({ questionFiles, chapters, exams, lessonFiles });
    expect(errors).toEqual([]);
  });
  it('les identifiants sont uniques et stables (registre)', () => {
    const ids = questions.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('aucune réponse « officielle » : les archives ne contiennent que des retranscriptions', () => {
    expect(questions.filter((q) => q.answerStatus === 'official')).toEqual([]);
  });
  it('les cas cliniques ont des étapes consécutives', () => {
    for (const id of new Set(questions.map((q) => q.caseId).filter(Boolean)) as Set<string>) {
      expect(caseSteps(id).map((q) => q.caseStep)).toEqual(caseSteps(id).map((_, i) => i + 1));
    }
  });
  it('chaque question est retrouvable par son examen d’origine', () => {
    const all = exams.flatMap((e) => questionsOfExam(e.id));
    expect(all.length).toBe(questions.length);
  });
  it('chapitres intégrés : nombre de questions extraites attendu', () => {
    expect(questions.filter((q) => q.chapter === 'oesophage').length).toBe(70);
    expect(questions.filter((q) => q.chapter === 'estomac').length).toBe(51);
    expect(questions.filter((q) => q.chapter === 'grele').length).toBe(50);
    expect(questions.filter((q) => q.chapter === 'mici').length).toBe(44);
    expect(questions.filter((q) => q.chapter === 'colon').length).toBe(68);
    expect(questions.filter((q) => q.chapter === 'biliaire').length).toBe(49);
    expect(questions.filter((q) => q.chapter === 'pancreas').length).toBe(46);
    expect(questions.filter((q) => q.chapter === 'procto').length).toBe(15);
    expect(questions.filter((q) => q.chapter === 'foie').length).toBe(116);
    expect(questions.filter((q) => q.chapter === 'urgences').length).toBe(25);
  });
  it('chaque chapitre disponible a des questions et des leçons', () => {
    for (const c of chapters.filter((c) => c.status === 'available')) {
      expect(questions.some((q) => q.chapter === c.id)).toBe(true);
      expect(c.lessons.length).toBeGreaterThan(0);
    }
  });
});
