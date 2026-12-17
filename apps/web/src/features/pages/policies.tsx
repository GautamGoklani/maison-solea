import { useHotel } from '../../services'
export type Policy = 'privacy' | 'terms' | 'cancellation'
export const policyTitles: Record<Policy, string> = {
  privacy: 'Privacy policy',
  terms: 'Terms of stay',
  cancellation: 'Cancellation policy',
}
const policies: Record<Policy, [string, string[]][]> = {
  privacy: [
    [
      'What we collect',
      [
        'When you book, we record your name, email, phone number, country, arrival time, occasion and any requests you share with us.',
        'When you write to us or request a table, we record your contact details and your message.',
        'If you create a guest account, we also store a protected form of your password. We cannot read it.',
      ],
    ],
    [
      'How we use it',
      [
        'We use your details to hold your room, prepare for your arrival and answer your questions. Only the hotel’s hosts can see them. We do not sell them or use them for advertising.',
      ],
    ],
    [
      'Your private booking link',
      [
        'Anyone who has the link can view, change or cancel that stay. Keep it somewhere safe, and share it only with people travelling with you.',
      ],
    ],
    [
      'Cookies and your browser',
      [
        'We use one cookie to keep you signed in and another for hosts. Saved rooms and room comparisons stay in your browser. An unfinished booking is kept until you close the tab.',
      ],
    ],
    [
      'How long we keep it',
      [
        'Bookings, messages and accounts are kept until the hotel removes them. Demo workspaces can be removed one day after they are created.',
      ],
    ],
  ],
  terms: [
    [
      'Your reservation',
      [
        'A reservation is confirmed once you receive a reference. If you ask for host approval, we hold your room for 15 minutes while a host decides. The request ends if it is not approved in that time.',
        'The lead guest should be 18 or over, and each room needs at least one adult.',
      ],
    ],
    [
      'Arrival and departure',
      [
        'Rooms are ready from 2 pm and departure is by 11 am. Early check-in from 11 am and late check-out until 3 pm can be added when you book, subject to confirmation.',
      ],
    ],
    [
      'Rates and taxes',
      [
        'Rates are in Indian rupees, per room and per night. Friday and Saturday nights carry a 10% supplement, and seasonal rates apply on some dates. Each guest beyond two per room costs ₹1,500 a night. The total shown before you confirm includes tax.',
        'Extras are charged once per stay. Offers apply to the room rate only, and one offer can be used per stay.',
      ],
    ],
    [
      'During your stay',
      [
        'Please keep to the number of guests booked, treat the house with care and keep noise low in the courtyards after 10 pm. Smoking is welcome outdoors only.',
      ],
    ],
    [
      'Experiences',
      [
        'A host will arrange times for your experiences after you book. Boat rides and other outdoor plans depend on the weather.',
      ],
    ],
  ],
  cancellation: [
    [
      'Cancelling your stay',
      [
        'You can cancel free of charge until 2 pm on your arrival date, hotel time. Open your private link or guest account and choose Cancel stay. Your rooms are released straight away.',
        'After that time, please contact the hotel and a host will help you.',
      ],
    ],
    [
      'Changing your dates',
      [
        'You can move your stay until the same time, if your room is free on the new dates. We show you the new total before you decide. An offer with a minimum stay is removed if the new dates are too short for it.',
      ],
    ],
    [
      'If you do not arrive',
      [
        'A stay may be marked as a no-show if we have not heard from you on your arrival date, and your rooms may be released.',
      ],
    ],
    [
      'Requests awaiting approval',
      ['You can cancel a request at any time before it is approved. It also ends by itself after 15 minutes.'],
    ],
  ],
}
export function PolicyText({ name }: { name: Policy }) {
  const email = useHotel().settings[0]?.email
  return (
    <div className="policy">
      <p className="notice">
        Sample policy for a fictional hotel. No payment is taken and no accommodation is provided, so
        please use made-up details.
      </p>
      {policies[name].map(([title, text]) => (
        <section key={title}>
          <h3>{title}</h3>
          {text.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </section>
      ))}
      {email && (
        <section>
          <h3>Questions</h3>
          <p>
            Write to <a href={'mailto:' + email}>{email}</a>.
          </p>
        </section>
      )}
    </div>
  )
}
