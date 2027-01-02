import { Component, computed, signal } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { loadSeating } from './seating.js'

@Component({
  selector: 'app-seating',
  template: `
    <main>
      <h1>Plan the seating</h1>
      <p>Move the slider to see how many rows you need.</p>
      <label for="guests">Guests: {{ guests() }}</label>
      <input #slider id="guests" type="range" min="1" max="8" autocomplete="off" [value]="guests()"
             [disabled]="!rule()" (input)="guests.set(slider.valueAsNumber)">
      <output for="guests">{{ rows() }}</output>
      @if (warning()) {
        <p role="alert">Check the rule in the terminal. Using the last working version.</p>
      }
    </main>
  `,
})
class Seating {
  readonly guests = signal(4)
  readonly warning = signal(false)
  readonly rule = signal<typeof import('./main.blasto') | undefined>(undefined)
  readonly message = signal('Loading…')
  readonly rows = computed(() => this.rule()?.seating(this.guests()) ?? this.message())

  async ngOnInit() {
    try {
      this.rule.set(await loadSeating())
    } catch {
      this.message.set('Could not load seating. Reload to try again.')
    }
  }
}

export const application = bootstrapApplication(Seating)
