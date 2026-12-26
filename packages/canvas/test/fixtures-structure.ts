// Structure files the tests share: made-up places, no real organisation. `library` is the example in docs/diagrams.md.
import YAML from 'yaml'

export const libraryYaml = `title: Town library
as_of: 2026-03-02

nodes:
  - id: librarian
    name: Librarian
    kind: person
    does: Buys books and decides who may borrow
  - id: assistant
    name: Shelf assistant
    kind: agent
    does: Answers readers and proposes what to buy
  - id: reminders
    name: Reminder job
    kind: program
    does: Every night, finds the loans that are due
  - id: register
    name: Loan register
    kind: store
    does: "One line per loan: who, what, until when"
    facts:
      - { label: Open loans, value: 412 }
      - { label: Overdue, value: 18 }
    opens: lending-workflow
  - id: room
    name: Reading room
    kind: resource
    does: Quiet seats for readers
    limit: 12 seats, 3 hours each
  - id: supplier
    name: Book supplier
    kind: outside
    does: Sells and delivers books

groups:
  - id: office
    name: Back office
    members: [reminders, register]

links:
  - from: librarian
    to: assistant
    kind: control
    label: asks for a buying list
    back: { kind: data, label: proposed titles }
  - { from: librarian, to: supplier, kind: control, label: orders books }
  - { from: assistant, to: register, kind: data, label: new loans }
  - { from: register, to: reminders, kind: data, label: loans due tomorrow }
  - { from: reminders, to: librarian, kind: event, label: loan is overdue }
  - { from: assistant, to: room, kind: control, label: books a seat }
`

/** Five nodes with two both-way links and no groups. */
export const bakeryYaml = `title: Corner bakery
nodes:
  - { id: baker, name: Baker, kind: person, does: Decides what to bake each morning }
  - { id: planner, name: Dough planner, kind: agent, does: Works out how much flour the day needs }
  - { id: oven, name: Oven, kind: resource, does: Bakes one batch at a time, limit: 40 loaves a batch }
  - { id: till, name: Till, kind: program, does: Takes payment and counts what was sold }
  - { id: mill, name: Flour mill, kind: outside, does: Delivers flour twice a week }
links:
  - { from: baker, to: planner, kind: control, label: asks for tomorrow's plan, back: { kind: data, label: the plan } }
  - { from: planner, to: mill, kind: control, label: orders flour }
  - { from: baker, to: oven, kind: control, label: books a batch, back: { kind: event, label: batch is done } }
  - { from: till, to: planner, kind: data, label: what sold today }
`

/** Fifteen nodes, a nested group, a hub, long and Chinese labels, wires that skip layers. */
export const festivalYaml = `title: River festival
as_of: 2026-05-01
nodes:
  - { id: director, name: Festival director, kind: person, does: Sets the budget and signs off the programme }
  - { id: curator, name: Programme curator, kind: person, does: Picks the acts and the order of the stages }
  - { id: scheduler, name: Schedule assistant, kind: agent, does: Fits the acts into slots and warns when two clash }
  - { id: site, name: Site manager, kind: person, does: Builds the stages and keeps the ground safe }
  - { id: crew, name: Stage crew, kind: person, does: Sets up sound and light for every act }
  - { id: volunteers, name: Volunteer desk, kind: agent, does: Finds a helper for every open shift }
  - { id: programme, name: Programme, kind: store, does: "One line per act: stage, start, length", facts: [{ label: Acts, value: 64 }, { label: Unconfirmed, value: 7 }] }
  - { id: shifts, name: 班表, kind: store, does: 每個時段誰在哪一站，還缺幾個人, facts: [{ label: 空班, value: 12 }] }
  - { id: tickets, name: Ticket shop, kind: program, does: Sells tickets and stops at the limit }
  - { id: gate, name: Gate counter, kind: program, does: Counts who is inside and tells the site when it is full }
  - { id: alerts, name: Weather watch, kind: program, does: Reads the forecast every hour }
  - { id: power, name: Shared generators, kind: resource, does: Power for the three stages, limit: 3 stages at once }
  - { id: city, name: City council, kind: outside, does: Gives the permit and inspects the site }
  - { id: bands, name: Bands, kind: outside, does: "Play, and send what they need on stage" }
  - { id: visitors, name: Visitors, kind: outside, does: Buy tickets and come to the river }
groups:
  - { id: ground, name: On the ground, members: [site, crew, people] }
  - { id: people, name: Helpers, members: [volunteers, shifts] }
  - { id: entrance, name: Entrance, members: [tickets, gate] }
links:
  - { from: director, to: curator, kind: control, label: budget and theme, back: { kind: data, label: programme to sign off } }
  - { from: director, to: site, kind: control, label: approves the plan }
  - { from: curator, to: scheduler, kind: control, label: asks for a schedule without clashes }
  - { from: scheduler, to: programme, kind: data, label: slots }
  - { from: curator, to: bands, kind: control, label: invites }
  - { from: bands, to: programme, kind: data, label: what they need on stage }
  - { from: programme, to: crew, kind: data, label: today's running order }
  - { from: site, to: crew, kind: control, label: build and strike }
  - { from: site, to: volunteers, kind: control, label: 請排人 }
  - { from: volunteers, to: shifts, kind: data, label: 補上名字, back: { kind: event, label: 有人請假 } }
  - { from: crew, to: power, kind: control, label: books a generator }
  - { from: visitors, to: tickets, kind: data, label: payment }
  - { from: tickets, to: gate, kind: data, label: tickets sold }
  - { from: gate, to: site, kind: event, label: the ground is full }
  - { from: alerts, to: site, kind: event, label: storm within the hour }
  - { from: alerts, to: director, kind: event, label: storm within the hour }
  - { from: city, to: director, kind: data, label: permit }
  - { from: site, to: city, kind: data, label: safety plan }
  - { from: tickets, to: director, kind: data, label: daily sales }
`

const content = (yaml: string) => {
  const { title: _t, ...c } = YAML.parse(yaml)
  return c
}
export const library = () => content(libraryYaml)
export const bakery = () => content(bakeryYaml)
export const festival = () => content(festivalYaml)
