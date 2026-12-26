import React, { useEffect, useState } from 'react'
import { ScrollView, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { community, fetchPage } from '../../services/api'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Input from '../../components/Input'

const labels = { pending: 'Awaiting review', published: 'Expert reply', declined: 'Not published' }

export default function CommunityScreen() {
  const { t, language } = useLanguage()
  const { colors } = useTheme()
  const [feed, setFeed] = useState({ questions: [] })
  const [draft, setDraft] = useState('')
  const [answers, setAnswers] = useState({})
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const body = { color: colors.textPrimary, fontSize: 16, lineHeight: 24 }
  const editor = { ...body, padding: 12, borderWidth: 1, borderRadius: 12, borderColor: colors.border,
    minHeight: 88, marginVertical: 12, textAlignVertical: 'top' }

  async function load(payload, id, more = false) {
    setBusy(true)
    setFailed(false)
    try {
      if (payload) {
        await community(payload, id)
        if (!id) { setDraft(''); setQuery('') }
      }
      const page = await fetchPage('community', more ? feed.next : null)
      setFeed({ expert: page.expert, next: page.next,
        questions: more ? feed.questions.concat(page.items) : page.items })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => { load() }, [])
  const questions = feed.questions.filter(q => (all || q.language === language) &&
    [q.text, q.answer].join(' ').toLowerCase().includes(query.toLowerCase().trim()))

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{
      maxWidth: 720, width: '100%', alignSelf: 'center', padding: 20, gap: 14,
    }}>
      <Text accessibilityRole="header" style={{ ...body, fontSize: 25, lineHeight: 32, fontWeight: '700' }}>{t('Community')}</Text>
      <Card>
        <Text style={body}>{t('Reviewed questions become public. Leave out personal details.')}</Text>
        <TextInput multiline maxLength={800} value={draft} editable={!busy} onChangeText={setDraft}
          accessibilityLabel={t('Ask a question')} placeholder={t('Ask a question')} placeholderTextColor={colors.textMuted} style={editor} />
        <Button title={t('Submit for review')} disabled={busy || draft.trim().length < 5}
          onPress={() => load({ text: draft.trim(), language })} />
      </Card>
      <Input value={query} onChangeText={setQuery} placeholder={t('Search discussions...')} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button title={t(all ? 'My language' : 'All languages')} variant="outline" onPress={() => setAll(!all)} />
        <Button title={t('Refresh')} variant="outline" loading={busy} onPress={() => load()} />
      </View>
      {failed && <Text accessibilityRole="alert" style={{ color: colors.error }}>{t('Request failed. Try again.')}</Text>}
      {!failed && !busy && !questions.length && !feed.next && <Text style={body}>{t('No discussions yet.')}</Text>}
      {questions.map(q => <Card key={q.id}>
        <Text style={{ color: colors.textSecondary }}>{q.created_at.slice(0, 10)} · {t(labels[q.status])}</Text>
        <Text style={{ ...body, fontWeight: '600', marginVertical: 8 }}>{q.text}</Text>
        {!!q.answer && <Text style={body}>{q.answer}</Text>}
        {feed.expert && !q.mine && q.status === 'pending' && <>
          <TextInput multiline style={editor} maxLength={1200} value={answers[q.id] || ''}
            accessibilityLabel={t('Expert reply')} onChangeText={value => setAnswers(old => ({ ...old, [q.id]: value }))} />
          <Button title={t('Publish reply')} disabled={busy || (answers[q.id] || '').trim().length < 5}
            onPress={() => load({ answer: answers[q.id] }, q.id)} />
          <Button title={t('Decline')} disabled={busy} variant="outline" style={{ marginTop: 8 }}
            onPress={() => load({ answer: null }, q.id)} />
        </>}
      </Card>)}
      {feed.next && <Button title={t('Load more')} disabled={busy} onPress={() => load(null, null, true)} />}
    </ScrollView>
  </SafeAreaView>
}
