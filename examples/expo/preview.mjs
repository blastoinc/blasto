// Selecting a dinner, party size or link dismisses the previous booking message.
export function initial(menu) {
  return { day: menu.days[0], guests: 2, link: menu.links[0], details: false }
}

export function change(state, action) {
  switch (action.type) {
    case 'day':
      return { ...state, day: action.day, details: false }
    case 'guests':
      return { ...state, guests: action.guests, details: false }
    case 'link':
      return { ...state, link: action.link, details: false }
    case 'reserve':
      return { ...state, details: state.link.showReserve === true }
    case 'dismiss':
      return { ...state, details: false }
    default:
      throw new Error('Unknown menu action')
  }
}
