import React, {ReactNode, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ProfileStackParamList} from '../interfaces/screentypes';
import {useUserContext} from '../hooks/auth';
import {API_URL} from '../services/api';
import {CustomWorkout, Friend, loadPhase2Page, phase2Request, Trainer} from '../services/phase2';

type Props = NativeStackScreenProps<ProfileStackParamList, 'Phase2'>;
type Section = Props['route']['params']['section'];
const sectionTitles: Record<Section, string> = {friends: 'Friends', trainers: 'Find a trainer', workouts: 'Share workouts'};

function Action({label, onPress, disabled = false}: {label: string; onPress: () => void; disabled?: boolean}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} onPress={onPress} disabled={disabled}
    style={[styles.button, disabled && styles.disabled]}><Text style={styles.buttonLabel}>{label}</Text></Pressable>;
}

function List<T extends {id: string | number}>({path, empty, renderItem}: {
  path: string; empty: string; renderItem: (item: T, refresh: () => void) => ReactNode;
}) {
  const [items, setItems] = useState<T[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const load = async (url: string, append = false) => {
    const version = ++generation.current;
    setPending(true);
    setError('');
    try {
      const page = await loadPhase2Page<T>(url);
      if (version !== generation.current) { return; }
      setItems(previous => append
        ? [...previous, ...page.results.filter(item => !previous.some(row => row.id === item.id))]
        : page.results);
      setNext(page.next);
    } catch (failure) {
      if (version === generation.current) { setError(errorText(failure)); }
    } finally {
      if (version === generation.current) { setPending(false); }
    }
  };
  const refresh = () => { void load(path); };
  useEffect(() => {
    void load(path);
    return () => { generation.current++; };
  }, [path]);

  return <>
    {items.map(item => <View key={item.id} style={styles.card}>{renderItem(item, refresh)}</View>)}
    {pending && <ActivityIndicator accessibilityLabel="Loading" />}
    {error ? <><Text accessibilityRole="alert">{error}</Text><Action label="Retry" onPress={refresh} /></>
      : !pending && items.length === 0 && <Text style={styles.body}>{empty}</Text>}
    {next && !pending && <Action label="Load more" onPress={() => { void load(next, true); }} />}
  </>;
}

function errorText(failure: unknown) {
  return failure instanceof Error ? failure.message : 'Please try again.';
}

function useAction() {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const run = async (action: () => Promise<unknown>) => {
    if (busy.current) { return; }
    busy.current = true;
    setPending(true);
    setError('');
    try { await action(); }
    catch (failure) { setError(errorText(failure)); }
    finally { busy.current = false; setPending(false); }
  };
  return {pending, error, run};
}

function ShareWorkout({item}: {item: CustomWorkout}) {
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [readError, setReadError] = useState('');
  const [retry, setRetry] = useState(0);
  const path = `workouts/${item.id}/share/`;
  const {pending, error, run} = useAction();
  useEffect(() => {
    let mounted = true;
    setReadError('');
    phase2Request<{url: string | null}>(path).then(result => {
      if (mounted) { setUrl(result.url); setLoaded(true); }
    }).catch(failure => {
      if (mounted) { setReadError(errorText(failure)); }
    });
    return () => { mounted = false; };
  }, [path, retry]);

  return <>
    <Text style={styles.name}>{item.name}</Text>
    {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    {loaded && <View style={styles.actions}>
      <Action label={url ? 'Share link' : 'Create and share link'} disabled={pending} onPress={() => void run(async () => {
        const activeUrl = url ?? (await phase2Request<{url: string}>(path, 'POST')).url;
        setUrl(activeUrl);
        await Share.share({message: activeUrl});
      })} />
      {url && <Action label="Revoke link" disabled={pending} onPress={() => void run(async () => {
        await phase2Request(path, 'DELETE');
        setUrl(null);
      })} />}
    </View>}
    {readError && <>
      <Text accessibilityRole="alert">{readError}</Text>
      <Action label="Retry" onPress={() => setRetry(previous => previous + 1)} />
    </>}
    {(pending || (!loaded && !readError)) && <ActivityIndicator accessibilityLabel="Updating link" />}
  </>;
}

function FriendActions({item, refresh}: {item: Friend; refresh: () => void}) {
  const {pending, error, run} = useAction();
  const path = `friends/${item.id}/`;
  const removeLabel = item.status === 'friends' ? 'Remove friend' : item.status === 'incoming' ? 'Decline' : 'Cancel request';
  return <>
    <Text style={styles.name}>{item.name}</Text>
    <Text style={styles.body}>{item.status === 'friends' ? 'Friend' : item.status === 'incoming' ? 'Incoming request' : 'Request sent'}</Text>
    <View style={styles.actions}>
      {item.status === 'incoming' && <Action label="Accept" disabled={pending} onPress={() => void run(async () => {
        await phase2Request(path, 'PATCH');
        refresh();
      })} />}
      <Action label={removeLabel} disabled={pending} onPress={() => void run(async () => {
        await phase2Request(path, 'DELETE');
        refresh();
      })} />
    </View>
    {error ? <Text accessibilityRole="alert">{error}</Text> : null}
  </>;
}

function Friends() {
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [invitation, setInvitation] = useState('');
  const [discoverable, setDiscoverable] = useState<boolean | null>(null);
  const [discoveryError, setDiscoveryError] = useState('');
  const [discoveryRetry, setDiscoveryRetry] = useState(0);
  const [listVersion, setListVersion] = useState(0);
  const {pending, error, run} = useAction();
  useEffect(() => {
    let mounted = true;
    setDiscoveryError('');
    phase2Request<{enabled: boolean}>('friend-discovery/').then(result => {
      if (mounted) { setDiscoverable(result.enabled); }
    }).catch(failure => {
      if (mounted) { setDiscoveryError(errorText(failure)); }
    });
    return () => { mounted = false; };
  }, [discoveryRetry]);

  return <>
    <View style={styles.card}>
      {discoverable !== null && <>
        <Text style={styles.body}>Profile discovery lets people find your profile and send a request by username.</Text>
        <Action label={discoverable ? 'Stop profile discovery' : 'Allow profile discovery'} disabled={pending}
          onPress={() => void run(async () => {
            const result = await phase2Request<{enabled: boolean}>('friend-discovery/', 'PATCH', {enabled: !discoverable});
            setDiscoverable(result.enabled);
          })} />
      </>}
      {discoveryError && <>
        <Text accessibilityRole="alert">{discoveryError}</Text>
        <Action label="Retry discovery setting" onPress={() => setDiscoveryRetry(previous => previous + 1)} />
      </>}
      <TextInput style={styles.input} accessibilityLabel="Friend username" placeholder="Friend username"
        value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
      <Action label="Send request" disabled={pending || !username.trim()} onPress={() => void run(async () => {
        await phase2Request('friends/', 'POST', {username: username.trim()});
        setUsername('');
        setListVersion(previous => previous + 1);
      })} />
    </View>
    <View style={styles.card}>
      <Text style={styles.name}>Invitation codes</Text>
      <Text style={styles.body}>Share a single-use code. It expires in seven days.</Text>
      <Action label="Share invitation" disabled={pending} onPress={() => void run(async () => {
        const result = await phase2Request<{code: string}>('friend-invitations/', 'POST', {});
        setInvitation(result.code);
        await Share.share({message: `Add me in Exercise Plus. Enter this code on the Friends screen: ${result.code}`});
      })} />
      {invitation ? <Text selectable style={styles.body}>{invitation}</Text> : null}
      <TextInput style={styles.input} accessibilityLabel="Invitation code" placeholder="Invitation code"
        value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} />
      <Action label="Redeem code" disabled={pending || !code.trim()} onPress={() => void run(async () => {
        await phase2Request('friend-invitations/', 'POST', {code: code.trim()});
        setCode('');
        setListVersion(previous => previous + 1);
      })} />
    </View>
    {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    <List<Friend> key={listVersion} path={`${API_URL}/phase2/friends/`} empty="Your friends and requests will appear here."
      renderItem={(item, refresh) => <FriendActions item={item} refresh={refresh} />} />
  </>;
}

export default function Phase2Screen({route, navigation}: Props) {
  const {user} = useUserContext();
  const {section} = route.params;
  const [trainer, setTrainer] = useState<Trainer | null>(null);
  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Action label="Back" onPress={() => trainer ? setTrainer(null) : navigation.goBack()} />
        <Text accessibilityRole="header" style={styles.title}>{sectionTitles[section]}</Text>
      </View>
      {user?.id && section === 'friends' && <Friends key={user.id} />}
      {user?.id && section === 'workouts' && <>
        <Text style={styles.body}>Anyone with an active link can view the workout text. You can revoke access here.</Text>
        <List<CustomWorkout> key={user.id} path={`${API_URL}/user-upload-workouts/`} empty="Add a custom workout from your profile to share it."
          renderItem={item => <ShareWorkout item={item} />} />
      </>}
      {user?.id && section === 'trainers' && (trainer ? <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.name}>{trainer.name}</Text>
        {!!trainer.specialty && <Text style={styles.body}>{trainer.specialty}</Text>}
        {!!trainer.biography && <Text style={styles.body}>{trainer.biography}</Text>}
      </View> : <List<Trainer> key={user.id} path={`${API_URL}/phase2/trainers/`} empty="There are no listed trainers yet."
        renderItem={item => <>
          <Text style={styles.name}>{item.name}</Text>
          {!!item.specialty && <Text style={styles.body}>{item.specialty}</Text>}
          <Action label={`View ${item.name}'s profile`} onPress={() => setTrainer(item)} />
        </>} />)}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#f2f2f2'},
  content: {padding: 18, gap: 14},
  header: {flexDirection: 'row', alignItems: 'center', gap: 12},
  title: {fontSize: 24, fontWeight: '700', color: '#161616'},
  card: {padding: 16, gap: 9, backgroundColor: '#fff', borderRadius: 13},
  name: {fontSize: 17, fontWeight: '600', color: '#161616'},
  body: {fontSize: 14, lineHeight: 21, color: '#444'},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  input: {borderColor: '#a8a8a8', borderWidth: 1, borderRadius: 8, minHeight: 44, paddingHorizontal: 12, color: '#161616'},
  button: {minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#161616'},
  buttonLabel: {color: 'white', fontSize: 14, fontWeight: '600'},
  disabled: {opacity: 0.5},
});
