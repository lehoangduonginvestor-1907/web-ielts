// Chủ đề Speaking tự soạn (không lấy từ sách), đủ ba phần, xoay quanh các mảng hay gặp mà bộ đầu chưa có.
import type { SpeakingTopic } from './types';

export const ORIGINAL_TOPICS: SpeakingTopic[] = [
  {
    id: 's-food',
    title: 'Food, Cooking & Eating Together',
    themeVi: 'Cooking · A Meal for Others & Changing Diets',
    cueType: 'experience',
    part1: {
      topic: 'Food & Cooking',
      questions: [
        'What did you usually eat for breakfast when you were a child?',
        'Do you prefer eating at home or in a restaurant?',
        'Who does most of the cooking in your home?',
        'Is there any food from another country that you would like to learn to cook?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a meal that you cooked or helped to cook for other people.',
      bullets: ['what the meal was', 'who you cooked it for', 'how you prepared it', 'and explain how you felt about cooking this meal.'],
      followUp: 'Do you often cook for other people?',
      prepHintsVi: [
        'A simple dish is fine. What makes the talk interesting is the story: who came, and what went right or wrong.',
        'Use cooking verbs in the past: chopped, boiled, fried, added, burned, tasted.',
        'Finish with the reaction of the people who ate it. That covers the "how you felt" bullet naturally.',
      ],
    },
    part3: {
      theme: 'Diets & Food in Society',
      questions: [
        'Why do some families no longer eat together every day?',
        'How have eating habits in your country changed in recent decades?',
        'Should schools teach every child how to cook?',
        'Do you think people will eat less meat in the future?',
      ],
    },
    usefulVocab: [
      { word: 'from scratch', pos: 'adv.phr', vi: 'from the beginning, using basic ingredients', context: 'My grandmother makes the soup from scratch.' },
      { word: 'a home-cooked meal', pos: 'n.phr', vi: 'food prepared at home rather than bought', context: 'Nothing beats a home-cooked meal after a long day.' },
      { word: 'follow a recipe', pos: 'v.phr', vi: 'cook by reading instructions step by step', context: 'I followed a recipe I had found online.' },
      { word: 'grab a bite to eat', pos: 'v.phr', vi: 'eat something quickly', context: 'Most office workers just grab a bite to eat near work.' },
    ],
  },
  {
    id: 's-work',
    title: 'Jobs, Skills & Working Life',
    themeVi: 'Work or Studies · Someone Good at Their Job & Careers',
    cueType: 'person',
    part1: {
      topic: 'Work or Studies',
      questions: [
        'Do you work, or are you a student?',
        'What do you like most about your job or your studies?',
        'Do you prefer to work or study in the morning or in the evening?',
        'What job did you want to do when you were a child?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a person you know who is very good at their job.',
      bullets: ['who this person is', 'what job they do', 'how you know they are good at it', 'and explain what other people could learn from this person.'],
      followUp: 'Would you like to do the same job as this person?',
      prepHintsVi: [
        'Choose someone you have actually watched at work: a teacher, a hairdresser, a nurse, a relative.',
        'Do not only list adjectives. Give one scene that proves the skill ("Once, a customer was angry and she…").',
        'Remember the third person -s: she knows, he works, she never gets angry.',
      ],
    },
    part3: {
      theme: 'Careers & the World of Work',
      questions: [
        'What makes a job satisfying: the salary, the people or the work itself?',
        'Is it better to stay with one company for a long time or to change jobs often?',
        'Which jobs do you think will disappear in the next twenty years?',
        'Do schools in your country prepare young people well for working life?',
      ],
    },
    usefulVocab: [
      { word: 'job satisfaction', pos: 'n.phr', vi: 'the pleasure you get from your work', context: 'For many nurses, job satisfaction matters more than money.' },
      { word: 'have a way with people', pos: 'v.phr', vi: 'be naturally good at dealing with people', context: 'She has a way with people, so nobody stays angry for long.' },
      { word: 'pay attention to detail', pos: 'v.phr', vi: 'be careful about small things', context: 'A good tailor pays attention to detail.' },
      { word: 'climb the career ladder', pos: 'v.phr', vi: 'move up to better positions at work', context: 'Some people change companies to climb the career ladder faster.' },
    ],
  },
  {
    id: 's-travel',
    title: 'Journeys & Plans That Go Wrong',
    themeVi: 'Holidays · A Journey with Problems & Modern Tourism',
    cueType: 'experience',
    part1: {
      topic: 'Travel & Holidays',
      questions: [
        'How do you usually spend your holidays?',
        'Do you prefer travelling alone or with other people?',
        'What do you always take with you when you travel?',
        'Do you like to plan a trip carefully or decide things on the way?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a journey that did not go as you had planned.',
      bullets: ['where you were going', 'what went wrong', 'what you did about it', 'and explain how you felt at the end of the journey.'],
      followUp: 'Do you still talk about this journey with other people?',
      prepHintsVi: [
        'A small problem is enough: a missed bus, heavy rain, a wrong address, a lost phone.',
        'Tell it in order and mix the past tenses: "I had booked…, but when we arrived, it was raining…".',
        'Keep 20–30 seconds for the feeling and what you would do differently now.',
      ],
    },
    part3: {
      theme: 'Tourism Today',
      questions: [
        'Why do some people enjoy travelling to the same place every year?',
        'What problems can large numbers of tourists cause for local people?',
        'Has the internet made travelling easier or more stressful?',
        'Do you think people learn more from travelling than from books?',
      ],
    },
    usefulVocab: [
      { word: 'go according to plan', pos: 'v.phr', vi: 'happen in the way you expected', context: 'Nothing went according to plan on the first day.' },
      { word: 'be stuck in traffic', pos: 'v.phr', vi: 'be unable to move because of too many vehicles', context: 'We were stuck in traffic for two hours.' },
      { word: 'make the best of it', pos: 'v.phr', vi: 'try to enjoy a bad situation', context: 'The hotel was closed, but we made the best of it.' },
      { word: 'off the beaten track', pos: 'adv.phr', vi: 'far from places that most tourists visit', context: 'I love small villages that are off the beaten track.' },
    ],
  },
  {
    id: 's-music',
    title: 'Music & Live Performances',
    themeVi: 'Music Tastes · A Live Show & the Value of the Arts',
    cueType: 'experience',
    part1: {
      topic: 'Music',
      questions: [
        'What kind of music do you listen to most often?',
        'When and where do you usually listen to music?',
        'Did you learn to play a musical instrument at school?',
        'Has your taste in music changed since you were younger?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a live performance that you enjoyed watching.',
      bullets: ['what the performance was', 'where and when you saw it', 'who you were with', 'and explain why you enjoyed it so much.'],
      followUp: 'Would you go to a similar performance again?',
      prepHintsVi: [
        'It can be small: a school play, a street musician or a cousin singing at a wedding.',
        'Describe with the senses: what you saw, what you heard and what the crowd was doing.',
        'For "why", give two separate reasons so that you do not repeat "it was great".',
      ],
    },
    part3: {
      theme: 'Music & the Arts in Society',
      questions: [
        'Why do people pay a lot of money for concerts when they can listen online for free?',
        'Should every child have music lessons at school?',
        'How has technology changed the way musicians reach their audience?',
        'Do you think traditional music will survive in the modern world?',
      ],
    },
    usefulVocab: [
      { word: 'a catchy tune', pos: 'n.phr', vi: 'a melody that is easy to remember', context: 'It was such a catchy tune that I sang it all week.' },
      { word: 'the atmosphere was electric', pos: 'phr', vi: 'everybody there felt very excited', context: 'When the band came on stage, the atmosphere was electric.' },
      { word: 'give me goosebumps', pos: 'v.phr', vi: 'make my skin react because I feel strong emotion', context: 'Her voice gave me goosebumps.' },
      { word: 'perform in front of', pos: 'v.phr', vi: 'sing, play or act while people watch', context: 'He is not afraid to perform in front of a large crowd.' },
    ],
  },
  {
    id: 's-home',
    title: 'Homes & Neighbours',
    themeVi: 'Your Home · A Neighbour & Living in a Community',
    cueType: 'person',
    part1: {
      topic: 'Your Home',
      questions: [
        'Do you live in a house or a flat?',
        'Which room in your home do you like best?',
        'Is there anything you would like to change about your home?',
        'How long have you lived there?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a neighbour you remember well.',
      bullets: ['who this neighbour is or was', 'how you met', 'what this person is or was like', 'and explain why you remember them well.'],
      followUp: 'Are you still in contact with this neighbour?',
      prepHintsVi: [
        'Decide on the tense first: a neighbour now (present) or one from your childhood (past), and stay with it.',
        'Use "used to" for repeated actions in the past: "He used to give us fruit from his garden".',
        'One helpful or funny moment will fill more time than a long list of qualities.',
      ],
    },
    part3: {
      theme: 'Neighbours & Communities',
      questions: [
        'Do people in cities know their neighbours as well as people in villages do?',
        'What are the most common causes of problems between neighbours?',
        'Is it better for young adults to live with their parents or on their own?',
        'How could a city be designed to help people get to know each other?',
      ],
    },
    usefulVocab: [
      { word: 'next-door neighbour', pos: 'n.phr', vi: 'the person living in the house or flat beside yours', context: 'Our next-door neighbour was a retired teacher.' },
      { word: 'keep an eye on', pos: 'v.phr', vi: 'watch something or someone to make sure all is well', context: 'She keeps an eye on our flat when we are away.' },
      { word: 'close-knit community', pos: 'n.phr', vi: 'a group of people who know and support each other', context: 'I grew up in a close-knit community.' },
      { word: 'keep to yourself', pos: 'v.phr', vi: 'avoid talking much to other people', context: 'In big buildings, many people keep to themselves.' },
    ],
  },
  {
    id: 's-friends',
    title: 'Friendship & Staying in Touch',
    themeVi: 'Friends · An Old Friend & Relationships Online',
    cueType: 'person',
    part1: {
      topic: 'Friends',
      questions: [
        'How often do you see your friends?',
        'What do you usually do when you meet?',
        'Do you prefer to have a few close friends or many friends?',
        'How do you keep in touch with friends who live far away?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a friend you have known for a long time.',
      bullets: ['who this friend is', 'how you first met', 'what you do together', 'and explain why you have stayed friends for so long.'],
      followUp: 'Do you and this friend have similar personalities?',
      prepHintsVi: [
        'Use the present perfect for the length of time: "We have known each other for ten years / since primary school".',
        'Compare then and now: what you did together as children and what you do today.',
        'For the last bullet, think of one difficult moment when this friend supported you.',
      ],
    },
    part3: {
      theme: 'Friendship in the Modern World',
      questions: [
        'Is it harder to make new friends as an adult than as a child?',
        'Can people who only talk online be real friends?',
        'What qualities are most important in a close friend?',
        'Do you think friends influence young people more than their parents do?',
      ],
    },
    usefulVocab: [
      { word: 'hit it off', pos: 'v.phr', vi: 'like each other immediately', context: 'We hit it off on the first day of school.' },
      { word: 'be there for someone', pos: 'v.phr', vi: 'support someone when they need you', context: 'She has always been there for me.' },
      { word: 'lose touch', pos: 'v.phr', vi: 'stop communicating with someone', context: 'We nearly lost touch when he moved abroad.' },
      { word: 'have a lot in common', pos: 'v.phr', vi: 'share the same interests or opinions', context: 'We don’t have a lot in common, but we laugh at the same things.' },
    ],
  },
  {
    id: 's-news',
    title: 'News & Social Media',
    themeVi: 'Following the News · Good News & Trust in the Media',
    cueType: 'experience',
    part1: {
      topic: 'News & Social Media',
      questions: [
        'How do you usually find out what is happening in the world?',
        'What kind of news interests you most?',
        'How much time do you spend on social media each day?',
        'Do you ever read printed newspapers or magazines?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a piece of news that made you happy.',
      bullets: ['what the news was', 'how you heard about it', 'who you shared it with', 'and explain why it made you happy.'],
      followUp: 'Do you think the news is usually too negative?',
      prepHintsVi: [
        'It can be personal news (an exam result, a new baby) or public news (a sports win, a rescue).',
        'Start with the moment you heard it: where you were and what you were doing.',
        'Use reporting verbs: she told me that…, I read that…, they announced that….',
      ],
    },
    part3: {
      theme: 'The Media & the Truth',
      questions: [
        'Why do bad news stories get more attention than good ones?',
        'How can people decide whether a story on social media is true?',
        'Should children learn about the news at school?',
        'Do famous people have a right to keep their private lives out of the news?',
      ],
    },
    usefulVocab: [
      { word: 'break the news', pos: 'v.phr', vi: 'be the first to tell someone something important', context: 'My sister rang to break the news.' },
      { word: 'go viral', pos: 'v.phr', vi: 'spread very quickly on the internet', context: 'The video went viral within a few hours.' },
      { word: 'over the moon', pos: 'adj.phr', vi: 'extremely happy', context: 'My parents were over the moon when they heard.' },
      { word: 'take something with a pinch of salt', pos: 'v.phr', vi: 'not believe something completely', context: 'I take online stories with a pinch of salt.' },
    ],
  },
  {
    id: 's-animals',
    title: 'Animals & Wildlife',
    themeVi: 'Pets · A Wild Animal & Protecting Species',
    cueType: 'thing',
    part1: {
      topic: 'Animals & Pets',
      questions: [
        'Have you ever had a pet?',
        'Are pets popular in your country?',
        'What animals can you often see where you live?',
        'Did you like visiting zoos when you were a child?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a wild animal that you find interesting.',
      bullets: ['what the animal is', 'what it looks like', 'where you have seen it or learned about it', 'and explain why you find it interesting.'],
      followUp: 'Would you like to see this animal in its natural home?',
      prepHintsVi: [
        'Pick an animal you can describe easily: size, colour, what it eats, how it moves.',
        'If you have never seen one, say so and describe a film or book: "I have only seen them on TV, but…".',
        'Prepare one surprising fact to use in the last bullet.',
      ],
    },
    part3: {
      theme: 'Protecting Wildlife',
      questions: [
        'Why are some animals in danger of disappearing?',
        'Is it right to keep wild animals in zoos?',
        'Who should pay for protecting wildlife: governments or individuals?',
        'What can children learn from looking after a pet?',
      ],
    },
    usefulVocab: [
      { word: 'endangered species', pos: 'n.phr', vi: 'a kind of animal or plant that may soon disappear', context: 'Tigers are an endangered species.' },
      { word: 'in the wild', pos: 'adv.phr', vi: 'living free in nature, not in a zoo', context: 'I would love to see an elephant in the wild.' },
      { word: 'natural habitat', pos: 'n.phr', vi: 'the place where an animal normally lives', context: 'Forest fires destroy their natural habitat.' },
      { word: 'die out', pos: 'phr.v', vi: 'disappear completely as a species', context: 'Without protection, these birds could die out.' },
    ],
  },
  {
    id: 's-language',
    title: 'Languages & Communication',
    themeVi: 'Learning Languages · A Misunderstanding & How We Communicate',
    cueType: 'experience',
    part1: {
      topic: 'Languages',
      questions: [
        'How many languages can you speak?',
        'What do you find most difficult about learning English?',
        'Do you prefer to call people or to send them messages?',
        'Would you like to learn another language in the future?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a time when someone did not understand what you were trying to say.',
      bullets: ['who you were talking to', 'what you were trying to say', 'why it was difficult', 'and explain what you did to solve the problem.'],
      followUp: 'Do you find it easy to explain things to other people?',
      prepHintsVi: [
        'It could be a language problem, a bad phone line or a message that sounded rude by mistake.',
        'Report the conversation: "I asked him whether…, but he thought I meant…".',
        'End with the solution and a short lesson: gestures, drawing, a translation app, starting again.',
      ],
    },
    part3: {
      theme: 'Communication Then & Now',
      questions: [
        'Why do some people learn a new language more quickly than others?',
        'Will translation apps make learning languages unnecessary?',
        'Do people today listen to each other less than in the past?',
        'What is lost when a small language disappears?',
      ],
    },
    usefulVocab: [
      { word: 'get the wrong end of the stick', pos: 'v.phr', vi: 'understand something completely wrongly', context: 'He got the wrong end of the stick and brought me tea.' },
      { word: 'get my message across', pos: 'v.phr', vi: 'make people understand what I mean', context: 'I used my hands to get my message across.' },
      { word: 'pick up a language', pos: 'v.phr', vi: 'learn a language naturally, without lessons', context: 'Children pick up a language very quickly.' },
      { word: 'body language', pos: 'n.phr', vi: 'movements and expressions that show what you feel', context: 'You can understand a lot from body language.' },
    ],
  },
  {
    id: 's-decision',
    title: 'Advice & Decisions',
    themeVi: 'Making Choices · Useful Advice & Learning from Experience',
    cueType: 'thing',
    part1: {
      topic: 'Making Decisions',
      questions: [
        'Do you find it easy to make decisions?',
        'Who do you usually ask for help when you have a problem?',
        'Did you choose what to study by yourself?',
        'Have you ever changed your mind about something important?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a piece of advice that was useful to you.',
      bullets: ['what the advice was', 'who gave it to you', 'when you received it', 'and explain how it helped you.'],
      followUp: 'Do you like giving advice to other people?',
      prepHintsVi: [
        '"Advice" is uncountable: say "a piece of advice" or "some advice", never "an advice".',
        'Quote the advice in simple words, then explain the situation you were in at that time.',
        'Contrast before and after: "Before that, I used to…; since then, I have…".',
      ],
    },
    part3: {
      theme: 'Choices & Guidance',
      questions: [
        'Are older people always the best people to ask for advice?',
        'Why do some people find it hard to follow good advice?',
        'Is having too many choices a problem in modern life?',
        'Should parents make important decisions for their teenage children?',
      ],
    },
    usefulVocab: [
      { word: 'weigh up the pros and cons', pos: 'v.phr', vi: 'think about the good and bad sides before deciding', context: 'I always weigh up the pros and cons first.' },
      { word: 'sleep on it', pos: 'v.phr', vi: 'wait until the next day before deciding', context: 'My father told me to sleep on it.' },
      { word: 'learn the hard way', pos: 'v.phr', vi: 'learn from a bad experience', context: 'I ignored her advice and learned the hard way.' },
      { word: 'point me in the right direction', pos: 'v.phr', vi: 'give me advice that helps me start', context: 'My teacher pointed me in the right direction.' },
    ],
  },
  {
    id: 's-time',
    title: 'Time, Waiting & Patience',
    themeVi: 'Daily Routine · A Long Wait & the Pace of Life',
    cueType: 'experience',
    part1: {
      topic: 'Time & Routine',
      questions: [
        'Are you usually early, on time or late?',
        'What is the busiest day of your week?',
        'Do you use a calendar or a list to organise your time?',
        'What would you do if you had one extra hour every day?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe an occasion when you had to wait a long time for something.',
      bullets: ['what you were waiting for', 'where you were', 'what you did while you were waiting', 'and explain how you felt about waiting.'],
      followUp: 'Do you think you are a patient person?',
      prepHintsVi: [
        'It can be minutes (a queue, a doctor) or months (exam results, a parcel from abroad).',
        'The past continuous sets the scene: "I was sitting in the corridor and people were…".',
        'Show how the feeling changed: calm at first, then bored or worried, then relieved.',
      ],
    },
    part3: {
      theme: 'The Pace of Modern Life',
      questions: [
        'Are people less patient now than they were in the past?',
        'Why do so many people feel that they do not have enough time?',
        'How important is it to be on time in your culture?',
        'Has technology given us more free time or less?',
      ],
    },
    usefulVocab: [
      { word: 'kill time', pos: 'v.phr', vi: 'do something while you are waiting', context: 'I played a game on my phone to kill time.' },
      { word: 'lose track of time', pos: 'v.phr', vi: 'not notice how late it is', context: 'When I draw, I lose track of time.' },
      { word: 'be running late', pos: 'v.phr', vi: 'be behind schedule', context: 'The doctor was running late that day.' },
      { word: 'a hectic schedule', pos: 'n.phr', vi: 'a very busy timetable', context: 'With my hectic schedule, I hardly ever cook.' },
    ],
  },
  {
    id: 's-art',
    title: 'Photographs & Art',
    themeVi: 'Taking Photos · A Favourite Picture & Art in Public Life',
    cueType: 'thing',
    part1: {
      topic: 'Photography',
      questions: [
        'Do you like taking photographs?',
        'What do you usually take photos of?',
        'Do you prefer to be in photos or to take them?',
        'Do you keep printed photos at home?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a photograph that you like very much.',
      bullets: ['what you can see in the photograph', 'when and where it was taken', 'who took it', 'and explain why you like it so much.'],
      followUp: 'Where do you keep this photograph?',
      prepHintsVi: [
        'Describe the picture with position phrases: in the foreground, behind us, on the left.',
        'Use the present continuous for what people are doing: "My brother is laughing".',
        'Then switch to the past to tell the story behind the photo. That gives you a whole extra minute.',
      ],
    },
    part3: {
      theme: 'Art & Society',
      questions: [
        'Do people take too many photographs nowadays?',
        'Why is some art so expensive?',
        'Should cities spend public money on statues and street art?',
        'Can a photograph change the way people think about a problem?',
      ],
    },
    usefulVocab: [
      { word: 'capture the moment', pos: 'v.phr', vi: 'take a photo that shows a special time well', context: 'This picture really captures the moment.' },
      { word: 'bring back memories', pos: 'v.phr', vi: 'make you remember the past', context: 'It brings back memories of my grandparents’ house.' },
      { word: 'in the background', pos: 'adv.phr', vi: 'in the part of a picture that is furthest away', context: 'You can see the mountains in the background.' },
      { word: 'a work of art', pos: 'n.phr', vi: 'a painting, sculpture or other thing made by an artist', context: 'Some people do not see graffiti as a work of art.' },
    ],
  },
  {
    id: 's-buildings',
    title: 'Buildings & Getting Around',
    themeVi: 'Transport · A Well-Designed Building & City Planning',
    cueType: 'place',
    part1: {
      topic: 'Transport',
      questions: [
        'How do you usually travel to work or school?',
        'Is public transport good where you live?',
        'Do you prefer to walk or to cycle for short trips?',
        'What do you do during long bus or train journeys?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a public building that you think is well designed.',
      bullets: ['where the building is', 'what it is used for', 'what it looks like inside and outside', 'and explain why you think it is well designed.'],
      followUp: 'Do most people in your area like this building?',
      prepHintsVi: [
        'Think of a library, station, museum or shopping centre you know well enough to describe from memory.',
        'Move through the building in order: outside → entrance → main room → your favourite part.',
        '"Well designed" is more than "beautiful": talk about light, space, noise and how easy it is to use.',
      ],
    },
    part3: {
      theme: 'Planning Better Cities',
      questions: [
        'Should old buildings be protected even when they are expensive to repair?',
        'What makes a public place pleasant for people of all ages?',
        'Should cars be banned from the centre of large cities?',
        'Would you say that modern buildings around the world look too similar?',
      ],
    },
    usefulVocab: [
      { word: 'let in natural light', pos: 'v.phr', vi: 'allow sunlight to enter', context: 'The large windows let in plenty of natural light.' },
      { word: 'stand out', pos: 'phr.v', vi: 'be easy to notice because of being different', context: 'The library stands out from the grey buildings around it.' },
      { word: 'within walking distance', pos: 'adv.phr', vi: 'near enough to walk to', context: 'The station is within walking distance of my flat.' },
      { word: 'blend in with', pos: 'phr.v', vi: 'look similar to what is around it', context: 'The new school blends in with the old street.' },
    ],
  },
  {
    id: 's-rules',
    title: 'Rules & Fairness',
    themeVi: 'Rules at School · A Rule You Agree With & Law in Society',
    cueType: 'thing',
    part1: {
      topic: 'Rules',
      questions: [
        'Were there many rules at your school?',
        'Did you ever break a rule when you were a child?',
        'Are there any rules in your home?',
        'Do you think school uniforms are a good idea?',
      ],
    },
    part2: {
      cueCardTitle: 'Describe a rule at your school or workplace that you think is a good one.',
      bullets: ['what the rule is', 'who has to follow it', 'what happens if somebody breaks it', 'and explain why you think it is a good rule.'],
      followUp: 'Did you always agree with this rule?',
      prepHintsVi: [
        'Use modal verbs correctly: have to, must, are not allowed to, are supposed to.',
        'Give an example of somebody following or breaking the rule; it is easier than explaining in general.',
        'Use a conditional for the last bullet: "If we didn’t have this rule, …".',
      ],
    },
    part3: {
      theme: 'Rules, Laws & Fairness',
      questions: [
        'Why do some people break rules even when they know the consequences?',
        'Should children help to decide the rules at their school?',
        'Is it better to punish people or to educate them when they break the law?',
        'Do you think there are too many rules in modern life?',
      ],
    },
    usefulVocab: [
      { word: 'be supposed to', pos: 'v.phr', vi: 'be expected to do something because of a rule', context: 'We are supposed to turn off our phones in class.' },
      { word: 'get away with it', pos: 'v.phr', vi: 'do something wrong without being punished', context: 'Some students cheated and got away with it.' },
      { word: 'set a good example', pos: 'v.phr', vi: 'behave in a way that others should copy', context: 'Managers should set a good example.' },
      { word: 'treat everyone equally', pos: 'v.phr', vi: 'behave in the same way towards all people', context: 'A fair rule treats everyone equally.' },
    ],
  },
];
