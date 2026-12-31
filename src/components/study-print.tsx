import type { GeneratedStudy } from "@/lib/study-schema";
import { revisionContent } from "@/lib/study-reader";
import { ChapterTable } from "@/components/study-chapters";
import { StudyText } from "@/components/study-text";

export function StudyPrint({ content, exam, language, contentLanguage }: {
  content: GeneratedStudy; exam: string; language: string; contentLanguage: string;
}) {
  const revision = revisionContent(content);
  const shownConcepts = new Set(revision.concepts.flatMap(({ points }) => points));
  const extraFacts = revision.datesAndFormulas.filter((fact) => !shownConcepts.has(fact));
  return (
    <article className="study-print">
      <header>
        <p className="study-print-brand">ExamSarthi · Study Guide</p>
        <h1 lang={contentLanguage}>{content.videoTitle}</h1>
        <p>{exam} · {language}</p>
      </header>
      <section>
        <h2>Detailed Notes</h2>
        <div lang={contentLanguage}>
          {content.chapters?.length ? content.chapters.map(({ heading, sections, tables }, i) => (
            <section key={i}>
              <h3>{heading}</h3>
              {sections.map((section, j) => <div key={j}><h4>{section.heading}</h4><p className="whitespace-pre-line"><StudyText text={section.text} /></p></div>)}
              {tables.map((table, j) => <ChapterTable key={j} table={table} />)}
            </section>
          )) : <p className="whitespace-pre-line"><StudyText text={content.detailedAnalysis} /></p>}
        </div>
      </section>
      <section>
        <h2>Important One-Liners</h2>
        <ol lang={contentLanguage}>{content.oneLiners.map((point, i) => <li key={i}>{point}</li>)}</ol>
      </section>
      <section>
        <h2>Important Questions and Answers</h2>
        {content.importantQuestions?.length ? <ol lang={contentLanguage}>
          {content.importantQuestions.map(({ question, answer }, i) => (
            <li key={i} className="study-print-question"><strong>{question}</strong><p className="whitespace-pre-line">{answer}</p></li>
          ))}
        </ol> : <p>No separate questions and answers are available for this study kit.</p>}
      </section>
      <section>
        <h2>MCQ Practice</h2>
        <ol lang={contentLanguage}>
          {content.advancedMcqs.map(({ question, options, difficulty, topic }, index) => (
            <li key={index} className="study-print-question">
              <strong>{question}</strong>
              {(topic || difficulty) && <p>{[topic, difficulty].filter(Boolean).join(" · ")}</p>}
              <ol type="A">{options.map((option, i) => <li key={i}>{option}</li>)}</ol>
            </li>
          ))}
        </ol>
      </section>
      <section className="study-print-new-page">
        <h2>Answer Key and Explanations</h2>
        <ol lang={contentLanguage}>
          {content.advancedMcqs.map(({ explanation, correctAnswer, options }, index) => (
            <li key={index} className="study-print-question"><strong>{String.fromCharCode(65 + correctAnswer)} · {options[correctAnswer]}</strong><p>{explanation}</p></li>
          ))}
        </ol>
      </section>
      <section>
        <h2>Quick Revision</h2>
        <div lang={contentLanguage}>
          {revision.concepts.map(({ heading, points }, i) => <div key={i}><h3>{heading}</h3><ul>{points.map((point, j) => <li key={j}>{point}</li>)}</ul></div>)}
          {!!extraFacts.length && <ul>{extraFacts.map((point) => <li key={point}>{point}</li>)}</ul>}
          {revision.summaries.map(({ heading, recap }, i) => <div key={i}><h3>{heading}</h3><p>{recap}</p></div>)}
        </div>
      </section>
    </article>
  );
}
