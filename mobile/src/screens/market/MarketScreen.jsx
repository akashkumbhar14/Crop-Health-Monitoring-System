import PlantLoader from '../../components/PlantLoader'
import React, { useRef, useState } from 'react'
import {
  Image, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View, useWindowDimensions,
} from 'react-native'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { orders, fetchPage } from '../../services/api'

const products = {
  prod_1: {
    name: 'Sharbati wheat seeds', pack: '5 kg', category: 'Seeds', price: 850,
    image: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=600&fit=crop&q=80',
  },
  prod_2: {
    name: 'EcoGro liquid nitrogen', pack: '1 litre', category: 'Fertilizer', price: 320,
    image: 'https://images.unsplash.com/photo-1628352081506-83c43123ed6d?w=600&fit=crop&q=80',
  },
}
const fields = [
  ['name', 'Full name', 80], ['phone', 'Mobile number', 10],
  ['street', 'House, street or landmark', 180], ['city', 'Village or city', 80],
  ['state', 'State', 80], ['pin', 'PIN code', 6],
]
const stages = ['Cart', 'Delivery', 'Review']
const amount = n => '₹' + n.toLocaleString('en-IN')

export default function MarketScreen() {
  const { farmer } = useAuth()
  const { t, locale } = useLanguage()
  const { dark, colors } = useTheme()
  const wide = useWindowDimensions().width >= 760
  const scroll = useRef(null)
  const lock = useRef(false)
  const request = useRef(null)
  const [step, setStep] = useState('Market')
  const [cart, setCart] = useState({})
  const [direct, setDirect] = useState(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [address, setAddress] = useState({
    name: farmer.name || '', phone: farmer.phone?.replace(/^\+91/, '') || '',
    street: '', city: '', state: '', pin: '',
  })
  const [invalid, setInvalid] = useState([])
  const [receipts, setReceipts] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const items = direct || cart
  const count = Object.values(cart).reduce((sum, n) => sum + n, 0)
  const total = Object.entries(items).reduce((sum, [id, qty]) => sum + products[id].price * qty, 0)
  const color = dark ? '#F0F7F1' : '#183D32'
  const muted = dark ? '#B9CEC4' : '#50675D'
  const borderColor = dark ? '#385449' : '#D8E4DD'
  const surface = { backgroundColor: dark ? '#1B3028' : '#FFFFFF', borderColor }
  const title = [s.title, { color }]
  const label = [s.label, { color }]
  const small = [s.small, { color: muted }]
  const stage = stages.indexOf(step)

  function go(next) {
    if (lock.current) return
    setStep(next)
    setError('')
    if (next === 'Market') setDirect(null)
    scroll.current?.scrollTo({ y: 0, animated: false })
  }

  function action(text, onPress, primary = false, disabled = false, key) {
    return (
      <TouchableOpacity key={key} onPress={onPress} disabled={disabled || busy} accessibilityRole="button"
        style={[s.button, { borderColor }, primary && s.primary, (disabled || busy) && { opacity: 0.55 }]}>
        <Text style={[s.label, { color: primary ? '#FFFFFF' : color }]}>{text}</Text>
      </TouchableOpacity>
    )
  }

  function adjust(id, quantity) {
    const updated = { ...items }
    if (quantity > 0) updated[id] = Math.min(quantity, 99)
    else delete updated[id]
    if (direct) setDirect(updated)
    else setCart(updated)
  }

  function review() {
    const failed = fields.filter(([key]) => {
      if (key === 'phone') return !/^[6-9]\d{9}$/.test(address.phone)
      if (key === 'pin') return !/^[1-9]\d{5}$/.test(address.pin)
      return address[key].trim().length < (key === 'street' ? 5 : 2)
    }).map(([key]) => key)
    setInvalid(failed)
    if (!failed.length) go('Review')
    else scroll.current?.scrollTo({ y: 0, animated: true })
  }

  async function submit() {
    if (lock.current || !total) return
    lock.current = true
    setBusy(true)
    setError('')
    const delivery = Object.fromEntries(fields.map(([key]) => [key, address[key].trim()]))
    const payload = { items, delivery, expected_total: total }
    const signature = JSON.stringify(payload)
    if (request.current?.signature !== signature) {
      request.current = { signature, id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) }
    }
    try {
      const receipt = await orders({ ...payload, request_id: request.current.id })
      request.current = null
      if (!direct) setCart({})
      setDirect(null)
      setReceipts([receipt])
      setStep('Order placed')
      scroll.current?.scrollTo({ y: 0, animated: false })
    } catch {
      setError('Could not confirm the order. Check your orders or retry.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const [next, setNext] = useState(null)
  async function history(more = false) {
    if (!more) {
      go('My orders')
      setReceipts([])
      setNext(null)
    }
    setError('')
    setBusy(true)
    try {
      const page = await fetchPage('orders', more ? next : null)
      setNext(page.next)
      setReceipts(old => more ? old.concat(page.items) : page.items)
    }
    catch { setError('Could not load orders.') }
    finally { setBusy(false) }
  }

  function lines(quantities, prices) {
    return Object.entries(quantities).map(([id, qty]) => {
      const item = products[id]
      const price = prices?.[id] ?? item?.price
      return (
        <View key={id} style={[s.line, { borderColor }]}>
          {item && <Image style={s.thumb} source={{ uri: item.image }} />}
          <View style={s.grow}>
            <Text style={label}>{item ? t(item.name) : id}</Text>
            <Text style={small}>{item && t(item.pack)} · {qty} × {amount(price)}</Text>
            {step === 'Cart' && <View style={s.row}>
              {action('−', () => adjust(id, qty - 1), false, qty === 1)}
              <Text style={label}>{qty}</Text>
              {action('+', () => adjust(id, qty + 1), false, qty === 99)}
              {action(t('Remove'), () => adjust(id, 0))}
            </View>}
          </View>
          <Text style={label}>{amount(qty * price)}</Text>
        </View>
      )
    })
  }

  function destination(data) {
    return <View style={s.gap}>
      <Text style={label}>{data.name} · {data.phone}</Text>
      <Text style={small}>{data.street}, {data.city}, {data.state} – {data.pin}</Text>
    </View>
  }

  const matches = Object.entries(products).filter(([, item]) =>
    (category === 'All' || category === item.category) &&
    [item.name, item.category, t(item.name), t(item.category)].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  )

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
        <View style={s.between}>
          {step === 'Market' ? <Text style={title}>{t('Market')}</Text> :
            action(t(stage > 0 ? stages[stage - 1] : 'Market'), () => go(stage > 0 ? stages[stage - 1] : 'Market'))}
          <View style={s.row}>
            {step !== 'My orders' && action(t('My orders'), () => history())}
            {stage < 0 && action(t('Cart') + ' · ' + count, () => { setDirect(null); go('Cart') }, true)}
          </View>
        </View>
        {process.env.EXPO_PUBLIC_DEMO === 'true' && <Text style={small}>{t('Demo shop. Use sample details. No shipment or payment.')}</Text>}
        {stage >= 0 && <View style={s.row}>{stages.map((name, i) =>
          <Text key={name} style={stage === i ? label : small}>{i + 1}. {t(name)}</Text>
        )}</View>}
        {step !== 'Market' && <Text style={title}>{t(step)}</Text>}
        {step === 'Market' && <>
          <TextInput value={search} onChangeText={setSearch} style={[s.input, surface, { color }]}
            placeholderTextColor={muted} placeholder={t('Search products')} />
          <View style={s.row}>{['All', 'Seeds', 'Fertilizer'].map(c => action(t(c), () => setCategory(c), c === category, false, c))}</View>
          {!matches.length && <Text style={small}>{t('No matching products')}</Text>}
          <View style={[s.gap, wide && { flexDirection: 'row' }]}>
            {matches.map(([id, item]) => (
              <View style={[s.card, surface, wide && { flex: 1 }]} key={id}>
                <Image style={s.photo} source={{ uri: item.image }} />
                <Text style={small}>{t(item.category)} · {t(item.pack)}</Text>
                <Text style={label}>{t(item.name)}</Text>
                <Text style={title}>{amount(item.price)}</Text>
                <View style={s.row}>
                  {action(t('Add to cart'), () => { adjust(id, (cart[id] || 0) + 1); go('Cart') }, false, cart[id] === 99)}
                  {action(t('Buy now'), () => { setDirect({ [id]: 1 }); go('Delivery') }, true)}
                </View>
              </View>
            ))}
          </View>
        </>}
        {step === 'Cart' && !total && <>
          <Text style={small}>{t('Your cart is empty')}</Text>
          {action(t('Continue shopping'), () => go('Market'), true)}
        </>}
        {stage >= 0 && total > 0 && <>
          {step === 'Delivery' && <View style={[s.card, surface]}>
            {fields.map(([key, name, max]) => (
              <View style={s.gap} key={key}>
                <Text style={label}>{t(name)}</Text>
                <TextInput accessibilityLabel={t(name)} value={address[key]} maxLength={max}
                  keyboardType={['phone', 'pin'].includes(key) ? 'number-pad' : 'default'}
                  onChangeText={value => {
                    setAddress({ ...address, [key]: value })
                    setInvalid(invalid.filter(k => k !== key))
                  }}
                  style={[s.input, { color, borderColor: invalid.includes(key) ? '#D55140' : borderColor }]} />
                {invalid.includes(key) && <Text style={small}>{t(key === 'phone' ? 'Enter a valid 10-digit mobile number' : key === 'pin' ? 'Enter a valid 6-digit PIN code' : 'Enter complete details')}</Text>}
              </View>
            ))}
          </View>}
          {step === 'Review' && <View style={[s.card, surface]}>
            {destination(address)}
            {action(t('Edit address'), () => go('Delivery'))}
          </View>}
          <View style={[s.card, surface]}>
            {step !== 'Delivery' && lines(items)}
            <View style={s.between}><Text style={small}>{t('Delivery')}</Text><Text style={label}>{t('Free')}</Text></View>
            <View style={s.between}><Text style={label}>{t('Total')}</Text><Text style={title}>{amount(total)}</Text></View>
            <Text style={small}>{t('Cash on delivery')} · {t('Pay the delivery person in cash.')}</Text>
            {step === 'Cart' && action(t('Proceed to checkout'), () => go('Delivery'), true)}
            {step === 'Delivery' && action(t('Review order'), review, true)}
            {step === 'Review' && action(t('Place order') + ' · ' + amount(total), submit, true)}
          </View>
        </>}
        {['Order placed', 'My orders'].includes(step) && <>
          {!busy && !error && !receipts.length && <Text style={small}>{t('No orders yet')}</Text>}
          {receipts.map(order => <View style={[s.card, surface]} key={order.id}>
            <Text selectable style={label}>{t('Order')} #{order.id}</Text>
            <Text style={small}>{new Date(order.created_at).toLocaleDateString(locale)} · {t('Order placed')}</Text>
            {lines(order.items, order.prices)}
            {destination(order.delivery)}
            <Text style={label}>{t('Cash on delivery')} · {amount(order.total)}</Text>
          </View>)}
          {step === 'My orders' && (next || error) && action(t(error ? 'Retry' : 'Load more'), () => history(!!next))}
          {action(t('Continue shopping'), () => go('Market'), true)}
        </>}
        {busy && <PlantLoader color={color} />}
        {!!error && <Text accessibilityRole="alert" style={label}>{t(error)}</Text>}
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: 18, gap: 18, paddingBottom: 64 },
  title: { fontSize: 24, fontWeight: '800' },
  label: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  small: { fontSize: 14, lineHeight: 22 },
  gap: { gap: 10 },
  grow: { flex: 1, gap: 8 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  card: { padding: 16, borderWidth: 1, borderRadius: 18, gap: 14 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderBottomWidth: 1, paddingBottom: 16 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, minHeight: 48, fontSize: 16 },
  photo: { width: '100%', height: 164, borderRadius: 12 },
  thumb: { width: 46, height: 46, borderRadius: 8 },
  button: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  primary: { backgroundColor: '#176346', borderColor: '#176346' },
})
