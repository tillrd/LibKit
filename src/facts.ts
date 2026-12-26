// Facts about the page for search engines and AI assistants (schema.org). Everything here is also visible on the page.
import type { Doc } from './ui/doc';

interface Page { site: string; address: string; home: string; lang: string; codes: string[]; name: string; heading: string; about: string; app: string; guide: boolean; doc: Doc | null; say: (key: string) => string }

export function facts({ site, address, home, lang, codes, name, heading, about, app, guide, doc, say }: Page) {
  const plain = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => say(k)).replace(/\[(.+?)\]\(\w+\)/g, '$1').replace(/\*\*/g, '');
  const author = { '@type': 'Person', '@id': site + '/#author', name: 'tillrd', url: 'https://github.com/tillrd' }, web = { '@type': 'WebSite', '@id': site + '/#site', name: app, url: site + '/' };
  const graph: object[] = [web, author];
  if (!name) graph.push({
    '@type': 'WebApplication', '@id': site + '/#app', name: app, url: address, description: about, image: site + '/icon-512.png', inLanguage: codes, author: { '@id': author['@id'] },
    applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  });
  else {
    const questions = doc ? doc.parts.flatMap((p) => p.qa || []) : [];
    graph.push({
      '@type': guide ? 'TechArticle' : questions.length ? 'FAQPage' : 'WebPage', '@id': address, url: address, inLanguage: lang, isPartOf: { '@id': web['@id'] }, description: plain(about),
      ...(guide ? { headline: heading, image: site + '/og.png', author: { '@id': author['@id'] } } : { name: heading }),
      ...(questions.length ? { mainEntity: questions.map(([q, a]) => ({ '@type': 'Question', name: plain(q), acceptedAnswer: { '@type': 'Answer', text: a.map(plain).join('\n') } })) } : {}),
    }, { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: app, item: home }, { '@type': 'ListItem', position: 2, name: heading, item: address }] });
  }
  // "<" could end the script element
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}
