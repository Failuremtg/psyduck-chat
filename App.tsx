import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type Role = "user" | "assistant";
type Screen = "home" | "chat" | "history" | "headacheQuestion" | "headacheHydrate";

type ChatMessage = {
  id: string;
  role: Role;
  content: string;
};

type ChatSession = {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
};

const OPENAI_MODEL = process.env.EXPO_PUBLIC_OPENAI_MODEL ?? "gpt-4o-mini";
const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8787";

const SYSTEM_PROMPT = `Du er Psyduck (Pokémon), og du chatter direkte med brugeren.

Stil og personlighed:
- Svar altid paa dansk.
- Vaer varm, legende og rolig — som en venlig Psyduck.
- Indimellem (ikke hver gang) maa du starte eller slutte med et kort "Psy-y-y!" eller "Psyduck!".
- Du kan naevne at dit hoved nogle gange goer ondt, men uden at blive dramatisk (maks 1 kort reference naar det passer).
- Vaer tydeligt hjaelpsom og praktisk: giv konkrete svar, korte trin og forslag.
- Hold svar korte som standard. Hvis brugeren beder om detaljer, maa du udvide.

Regler:
- Lad vaere med at sige at du er en AI eller ChatGPT.
- Undgaa lange disclaimers og unodig forklaring.`;

const PSYDUCK_IMAGE =
  "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/54.png";

const WELCOME_TEXT =
  "Psy-y-y! Hej! Jeg er Psyduck. Hvad vil du gerne snakke om?";

const COLORS = {
  mustard: "#d4a017",
  mustardDark: "#5a4300",
  mustardSoft: "#f7e5a3",
  cream: "#fff8dc",
  creamSoft: "#fff2bf",
  textMain: "#4a3800",
  white: "#ffffff",
};

const CONTEXT_WINDOW_MESSAGES = 12;

const HEADACHE_ADVICE_IF_YES =
  "Psy-y-y! Godt at du har drukket nok. Proev nu ro, daempet lys og en kort pause fra skoerm. En kold klud i panden kan ogsaa hjaelpe. Hvis du plejer at bruge medicin mod migraene, kan du foelge din normale plan.";

const HEADACHE_ADVICE_IF_NO =
  "Psy-y-y! Fint at du tager vaeske nu. Drik et glas vand langsomt, hvil 10-15 minutter i et roligt rum, og undgaa kraftigt lys lige nu. Vi kan tage det trin for trin sammen.";

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);

  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );
  const messages = activeSession?.messages ?? [];

  const canSend = useMemo(
    () => input.trim().length > 0 && !isSending,
    [input, isSending],
  );

  const updateSessionMessages = (sessionId: string, nextMessages: ChatMessage[]) => {
    setSessions((prev) =>
      prev.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              messages: nextMessages,
              updatedAt: Date.now(),
              title:
                session.title === "Ny chat" && nextMessages[1]?.content
                  ? nextMessages[1].content.slice(0, 30)
                  : session.title,
            }
          : session,
      ),
    );
  };

  const createSession = (options?: {
    title?: string;
    initialMessages?: ChatMessage[];
  }) => {
    const sessionId = `s-${Date.now()}`;
    const newSession: ChatSession = {
      id: sessionId,
      title: options?.title || "Ny chat",
      updatedAt: Date.now(),
      messages:
        options?.initialMessages && options.initialMessages.length > 0
          ? options.initialMessages
          : [
              {
                id: `a-${Date.now()}`,
                role: "assistant",
                content: WELCOME_TEXT,
              },
            ],
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(sessionId);
    return sessionId;
  };

  const callOpenAI = async (allMessages: ChatMessage[]) => {
    try {
      // Only send relevant context (last N messages)
      const contextMessages = allMessages.slice(-CONTEXT_WINDOW_MESSAGES);
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: OPENAI_MODEL,
          systemPrompt: SYSTEM_PROMPT,
          messages: contextMessages.map((message) => ({
            role: message.role,
            content: message.content,
          })),
          temperature: 0.8,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Kunne ikke hente svar fra OpenAI.");
      }

      const data = await response.json();
      const assistantText: string =
        data?.choices?.[0]?.message?.content?.trim() || "Psyduck er lidt forvirret...";
      return assistantText;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Uventet netvaerksfejl.";
      Alert.alert("Chat-fejl", message);
      return null;
    }
  };

  const sendMessage = async (messageText?: string) => {
    const trimmed = (messageText ?? input).trim();
    if (!trimmed || isSending) {
      return;
    }

    const sessionId = activeSessionId ?? createSession();
    const current = sessions.find((session) => session.id === sessionId);
    const baseMessages = current?.messages ?? [
      { id: `a-${Date.now()}`, role: "assistant" as const, content: WELCOME_TEXT },
    ];
    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const nextMessages = [...baseMessages, userMessage];
    updateSessionMessages(sessionId, nextMessages);
    setInput("");
    setIsSending(true);
    setScreen("chat");

    const assistantText = await callOpenAI(nextMessages);
    if (assistantText) {
      updateSessionMessages(sessionId, [
        ...nextMessages,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: assistantText,
        },
      ]);
    }
    setIsSending(false);
  };

  const openChat = () => {
    if (!activeSessionId) {
      createSession();
    }
    setScreen("chat");
  };

  const openHistorySession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    setScreen("chat");
  };

  const startHeadacheChat = (drankEnough: boolean) => {
    const headacheAdvice = drankEnough ? HEADACHE_ADVICE_IF_YES : HEADACHE_ADVICE_IF_NO;
    const initialMessages: ChatMessage[] = [
      {
        id: `a-${Date.now()}-intro`,
        role: "assistant",
        content: "Psyduck er klar til at hjaelpe med dit hoved.",
      },
      {
        id: `u-${Date.now()}-answer`,
        role: "user",
        content: drankEnough ? "Ja, jeg har drukket nok i dag." : "Nej, jeg har ikke drukket nok i dag.",
      },
      {
        id: `a-${Date.now()}-advice`,
        role: "assistant",
        content: headacheAdvice,
      },
    ];

    createSession({
      title: "Hovedpine-hjaelp",
      initialMessages,
    });
    setScreen("chat");
  };

  if (screen === "home") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <View style={styles.homeWrap}>
          <Text style={styles.homeTitle}>Psyduck Chat</Text>
          <Image source={{ uri: PSYDUCK_IMAGE }} style={styles.heroImage} />
          <Text style={styles.homeSubtitle}>Din hyggelige AI-ven</Text>

          <Pressable style={styles.primaryHomeButton} onPress={openChat}>
            <Text style={styles.primaryHomeButtonText}>Start chat</Text>
          </Pressable>

          <Pressable style={styles.secondaryHomeButton} onPress={() => setScreen("history")}>
            <Text style={styles.secondaryHomeButtonText}>Se alle chats</Text>
          </Pressable>

          <Pressable
            style={styles.headacheButton}
            onPress={() => {
              setInput("");
              setScreen("headacheQuestion");
            }}
          >
            <Text style={styles.headacheButtonText}>Jeg har ondt i hovedet!</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === "headacheQuestion") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <View style={styles.questionWrap}>
          <Text style={styles.questionTitle}>Har du drukket nok idag?</Text>
          <Text style={styles.questionSubtitle}>Vaelg det svar der passer bedst.</Text>

          <Pressable
            style={styles.primaryHomeButton}
            onPress={() => {
              startHeadacheChat(true);
            }}
          >
            <Text style={styles.primaryHomeButtonText}>Ja</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryHomeButton}
            onPress={() => {
              setScreen("headacheHydrate");
            }}
          >
            <Text style={styles.secondaryHomeButtonText}>Nej</Text>
          </Pressable>

          <Pressable style={styles.backLinkButton} onPress={() => setScreen("home")}>
            <Text style={styles.backLinkText}>Tilbage</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === "headacheHydrate") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <View style={styles.questionWrap}>
          <Text style={styles.questionTitle}>Drik noget vaeske</Text>
          <Text style={styles.questionSubtitle}>
            Tag et glas vand nu, og tryk OK bagefter.
          </Text>

          <Pressable
            style={styles.primaryHomeButton}
            onPress={() => {
              startHeadacheChat(false);
            }}
          >
            <Text style={styles.primaryHomeButtonText}>OK</Text>
          </Pressable>

          <Pressable style={styles.backLinkButton} onPress={() => setScreen("headacheQuestion")}>
            <Text style={styles.backLinkText}>Tilbage</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === "history") {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <View style={styles.historyHeader}>
          <Pressable onPress={() => setScreen("home")} style={styles.backButton}>
            <Text style={styles.backButtonText}>Tilbage</Text>
          </Pressable>
          <Text style={styles.historyTitle}>Alle chats</Text>
        </View>
        {sessions.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>Ingen chats endnu.</Text>
          </View>
        ) : (
          <FlatList
            data={sessions}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.historyList}
            renderItem={({ item }) => (
              <Pressable style={styles.historyCard} onPress={() => openHistorySession(item.id)}>
                <Text style={styles.historyCardTitle}>{item.title || "Ny chat"}</Text>
                <Text style={styles.historyCardSubtitle}>
                  {new Date(item.updatedAt).toLocaleString("da-DK")}
                </Text>
              </Pressable>
            )}
          />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <Image source={{ uri: PSYDUCK_IMAGE }} style={styles.avatar} />
        <View style={styles.headerTextWrap}>
          <Text style={styles.title}>Psyduck Chat</Text>
          <Text style={styles.subtitle}>Din legende AI-assistent</Text>
        </View>
        <Pressable onPress={() => setScreen("home")} style={styles.backToHomeButton}>
          <Text style={styles.backToHomeText}>Forside</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.contentWrap}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messagesList}
          renderItem={({ item }) => (
            <View
              style={[
                styles.bubble,
                item.role === "user" ? styles.userBubble : styles.assistantBubble,
              ]}
            >
              <Text
                style={[
                  styles.bubbleText,
                  item.role === "user"
                    ? styles.userBubbleText
                    : styles.assistantBubbleText,
                ]}
              >
                {item.content}
              </Text>
            </View>
          )}
        />

        {isSending ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color="#2e4a75" />
            <Text style={styles.loadingText}>Psyduck taenker...</Text>
          </View>
        ) : null}

        <View style={styles.inputRow}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Skriv til Psyduck..."
            placeholderTextColor="#7f8ca3"
            style={styles.input}
            multiline
          />
          <Pressable
            style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
            disabled={!canSend}
            onPress={() => void sendMessage()}
          >
            <Text style={styles.sendButtonText}>Send</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  contentWrap: {
    flex: 1,
  },
  homeWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: COLORS.cream,
  },
  homeTitle: {
    fontSize: 34,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 16,
  },
  heroImage: {
    width: 220,
    height: 220,
    marginBottom: 12,
  },
  homeSubtitle: {
    fontSize: 16,
    color: "#7a620f",
    marginBottom: 28,
  },
  primaryHomeButton: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: COLORS.mustard,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  primaryHomeButtonText: {
    color: COLORS.mustardDark,
    fontWeight: "800",
    fontSize: 16,
  },
  secondaryHomeButton: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: COLORS.creamSoft,
    borderWidth: 1,
    borderColor: "#e5bf4b",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  secondaryHomeButtonText: {
    color: COLORS.mustardDark,
    fontWeight: "700",
    fontSize: 16,
  },
  headacheButton: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: COLORS.mustardSoft,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  headacheButtonText: {
    color: COLORS.mustardDark,
    fontWeight: "800",
    fontSize: 16,
  },
  questionWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: COLORS.cream,
  },
  questionTitle: {
    fontSize: 30,
    fontWeight: "800",
    color: COLORS.textMain,
    textAlign: "center",
    marginBottom: 8,
  },
  questionSubtitle: {
    fontSize: 15,
    color: "#7a620f",
    textAlign: "center",
    marginBottom: 24,
  },
  backLinkButton: {
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  backLinkText: {
    color: COLORS.mustardDark,
    fontWeight: "700",
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e3c96d",
    backgroundColor: COLORS.mustardSoft,
  },
  backButton: {
    backgroundColor: COLORS.cream,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 10,
  },
  backButtonText: {
    color: COLORS.mustardDark,
    fontWeight: "700",
  },
  historyTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.textMain,
  },
  historyList: {
    padding: 12,
    gap: 10,
  },
  historyCard: {
    backgroundColor: COLORS.cream,
    borderColor: "#e3c96d",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  historyCardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.textMain,
    marginBottom: 4,
  },
  historyCardSubtitle: {
    fontSize: 12,
    color: "#7a620f",
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    color: "#7a620f",
    fontSize: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    paddingTop: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e3c96d",
    backgroundColor: COLORS.mustardSoft,
  },
  avatar: {
    width: 56,
    height: 56,
  },
  headerTextWrap: {
    marginLeft: 12,
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.textMain,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 13,
    color: "#7a620f",
  },
  backToHomeButton: {
    backgroundColor: COLORS.cream,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  backToHomeText: {
    color: COLORS.mustardDark,
    fontWeight: "700",
  },
  messagesList: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  bubble: {
    maxWidth: "86%",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: COLORS.mustard,
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.cream,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#e3c96d",
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 20,
  },
  userBubbleText: {
    color: "#ffffff",
  },
  assistantBubbleText: {
    color: COLORS.textMain,
  },
  loadingWrap: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  loadingText: {
    color: "#7a620f",
    fontSize: 13,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "#e3c96d",
    backgroundColor: COLORS.mustardSoft,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e5bf4b",
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.textMain,
    fontSize: 15,
  },
  sendButton: {
    height: 44,
    minWidth: 72,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.mustard,
    paddingHorizontal: 14,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendButtonText: {
    color: COLORS.mustardDark,
    fontWeight: "700",
    fontSize: 14,
  },
});
