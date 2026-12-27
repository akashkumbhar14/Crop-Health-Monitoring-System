// Match by article URL, never by array position. A refreshed RSS feed may have reordered stories.
export function withNewsText(stories, translations, language) {
  if (!stories || !translations) return stories
  const byLink = new Map(translations.map(row => [row.link, row]))
  return stories.map(story => {
    const row = byLink.get(story.link)
    if (!row?.title || row.language !== language) return story
    return { ...story, title: row.title, description: row.description || '', language }
  })
}
