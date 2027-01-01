import React, { useReducer } from 'react'
import { Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import menu from './menu.json'
import { change, initial } from './preview.mjs'

function Choice({ label, selected, onPress }) {
  // Web buttons expose their on/off state through aria-pressed.
  const state = Platform.OS === 'web' ? { 'aria-pressed': selected } : { accessibilityState: { selected } }
  return (
    <Pressable
      accessibilityRole="button"
      {...state}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, selected && styles.selected, pressed && styles.pressed]}
    >
      <Text style={[styles.choiceLabel, selected && styles.selectedLabel]}>{label}</Text>
    </Pressable>
  )
}

function Dish({ name, dollars }) {
  return (
    <View style={styles.dish}>
      <Text style={styles.dishName}>{name}</Text>
      <Text style={styles.price}>${dollars}</Text>
    </View>
  )
}

export default function Restaurant() {
  const [selection, dispatch] = useReducer(change, menu, initial)
  // Fast Refresh keeps the selection but replaces the generated menu.
  if (selection.menu !== menu) {
    dispatch({ type: 'menu', menu })
    return null
  }
  const { day, guests, link, details } = selection
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <StatusBar barStyle="light-content" />
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.column}>
            <Text style={styles.kicker}>WAGYU STEAKHOUSE</Text>
            <Text accessibilityRole="header" style={styles.title}>{menu.name}</Text>
            <View style={styles.card}>
              <View style={styles.choices}>
                {menu.days.map(item => (
                  <Choice key={item.day} label={item.day} selected={item === day}
                    onPress={() => dispatch({ type: 'day', day: item })} />
                ))}
              </View>
              <View style={styles.section} accessibilityLiveRegion="polite">
                <Text style={styles.heading}>Dinner · {day.hours}</Text>
                <Dish name={menu.mainCourse} dollars={menu.mainDollars} />
                <Dish name={day.side} dollars={day.dollars} />
              </View>
              <Text style={styles.address}>One ribeye and one side per guest</Text>
              <View style={styles.choices}>
                {day.subtotals.map((_, index) => (
                  <Choice key={index} label={index === 0 ? '1 guest' : `${index + 1} guests`}
                    selected={guests === index + 1}
                    onPress={() => dispatch({ type: 'guests', guests: index + 1 })} />
                ))}
              </View>
              <View style={styles.section} accessibilityLiveRegion="polite">
                <Text style={styles.subtotal}>Food subtotal {day.subtotals[guests - 1]}</Text>
                <Text style={styles.heading}>Before tax and tip</Text>
              </View>
              <Text style={styles.address}>{menu.address}</Text>
              {link?.showReserve === true ? (
                <Pressable accessibilityRole="button"
                  aria-expanded={details}
                  aria-controls={Platform.OS === 'web' && details ? 'booking-preview' : undefined}
                  onPress={() => dispatch({ type: details ? 'dismiss' : 'reserve' })}
                  style={({ pressed }) => [styles.reserve, pressed && styles.pressed]}>
                  <Text style={styles.reserveText}>{details ? 'Close preview' : 'Reserve'}</Text>
                </Pressable>
              ) : (
                <Text accessibilityLiveRegion="polite" style={styles.unavailable}>Booking link unavailable</Text>
              )}
              {details && (
                <Text nativeID="booking-preview" accessibilityLiveRegion="polite" style={styles.message}>
                  OpenTable would confirm your reservation. This preview makes no booking.
                </Text>
              )}
            </View>
            <View style={styles.preview}>
              <Text style={styles.kicker}>LINK PREVIEW</Text>
              <View style={styles.choices}>
                {menu.links.map(item => (
                  <Choice key={item.id} label={item.label} selected={item === link}
                    onPress={() => dispatch({ type: 'link', link: item })} />
                ))}
              </View>
              <Text style={styles.hint}>Change the sample link to check when guests see the booking button.</Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  )
}

const serif = Platform.select({ ios: 'Georgia', web: 'Georgia, serif', default: 'serif' })
const wine = '#411e22'
const cream = '#fffaee'
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: wine },
  scroll: { alignItems: 'center', paddingHorizontal: 16, paddingVertical: 32 },
  column: { width: '100%', maxWidth: 480 },
  kicker: { textAlign: 'center', letterSpacing: 3, fontSize: 12, fontWeight: '700', color: '#f4cda4' },
  title: { fontFamily: serif, fontSize: 40, textAlign: 'center', color: cream, marginTop: 6, marginBottom: 24 },
  card: { padding: 20, borderRadius: 12, backgroundColor: cream },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexBasis: '42%', flexGrow: 1, alignItems: 'center', justifyContent: 'center',
    minHeight: 46, padding: 8, borderRadius: 6, borderColor: '#977455', borderWidth: 1,
    backgroundColor: cream,
  },
  selected: { backgroundColor: '#285244', borderColor: '#285244' },
  choiceLabel: { color: wine, fontSize: 16, fontWeight: '600' },
  selectedLabel: { color: cream },
  pressed: { opacity: 0.75 },
  section: { marginVertical: 18, gap: 14 },
  heading: { color: '#755536', fontSize: 16, fontWeight: '600' },
  dish: { flexDirection: 'row', gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#d9c6ae' },
  dishName: { flex: 1, fontFamily: serif, color: wine, fontSize: 22 },
  price: { color: wine, fontSize: 18, fontVariant: ['tabular-nums'] },
  subtotal: { color: wine, fontSize: 21, fontWeight: '600', fontVariant: ['tabular-nums'] },
  address: { fontSize: 15, color: '#635346', marginBottom: 18 },
  reserve: { alignItems: 'center', padding: 14, borderRadius: 6, backgroundColor: wine },
  reserveText: { fontSize: 18, fontWeight: '600', color: cream },
  unavailable: { paddingVertical: 15, color: wine, textAlign: 'center', fontSize: 16 },
  message: { marginTop: 16, lineHeight: 22, color: wine, fontSize: 16 },
  preview: { marginTop: 26, gap: 12 },
  hint: { fontSize: 15, lineHeight: 22, textAlign: 'center', color: '#eddcc6' },
})
