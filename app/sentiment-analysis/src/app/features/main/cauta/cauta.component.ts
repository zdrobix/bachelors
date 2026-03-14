import { Component } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environment/environment.spec';
import { franc } from 'franc-min';

interface GeniusSong {
  id: number;
  title: string;
  primary_artist: {
    name: string;
  };
  song_art_image_url: string;
  url: string;
  lyrics_owner_id: number;
}

interface GeniusResponse {
  response: {
    hits: Array<{
      result: GeniusSong;
    }>;
  };
}

@Component({
  selector: 'app-cauta',
  templateUrl: './cauta.component.html',
  styleUrls: ['./cauta.component.css']
})
export class CautaComponent  {
[x: string]: any;
  searchQuery = '';
  searchResults: GeniusSong[] = [];
  isLoading = false;
  error = '';
  selectedSong: GeniusSong | null = null;
  lyricsWarning = '';

  // Lyrics modal properties
  showLyricsModal = false;
  currentLyricsSong: GeniusSong | null = null;
  currentLyrics = '';
  isLoadingLyrics = false;
  lyricsError = '';

  analyzedLyrics: Array<{line: string, emotion: string, color: string}> = [];

  private geniusToken = environment.geniusToken;

  constructor(private http: HttpClient) {}

  search(): void {
    if (!this.searchQuery.trim()) {
      this.error = 'Please enter a search query';
      return;
    }

    this.isLoading = true;
    this.error = '';
    this.searchResults = [];
    this.selectedSong = null;

    const geniusUrl = `https://api.genius.com/search?q=${encodeURIComponent(this.searchQuery)}`;
    const corsProxyUrl = `https://corsproxy.io/?${encodeURIComponent(geniusUrl)}`;

    fetch(corsProxyUrl, {
      headers: {
        'Authorization': `Bearer ${this.geniusToken}`
      }
    })
    .then(response => {
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return response.json();
    })
    .then((data: GeniusResponse) => {
      this.searchResults = data.response.hits.map(hit => hit.result);
      this.isLoading = false;
      if (this.searchResults.length === 0) {
        this.error = 'No songs found. Try another search.';
      }
    })
    .catch((err) => {
      this.isLoading = false;
      this.error = 'Unable to search songs. Please ensure your internet connection and API token are valid.';
      console.error('Search error:', err);
    });
  }

  selectSong(song: GeniusSong): void {
    this.selectedSong = song;
  }

  clearSelection(): void {
    this.selectedSong = null;
  }

  onKeyPress(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      this.search();
    }
  }

  fetchLyrics(song: GeniusSong): void {
    this.currentLyricsSong = song;
    this.showLyricsModal = true;
    this.isLoadingLyrics = true;
    this.lyricsError = '';
    this.currentLyrics = '';
    this.lyricsWarning = '';

    // Fetch the song page from Genius and scrape lyrics
    const corsProxyUrl = `https://corsproxy.io/?${encodeURIComponent(song.url)}`;

    fetch(corsProxyUrl)
      .then(response => {
        if (!response.ok) {
          throw new Error('Failed to fetch lyrics');
        }
        return response.text();
      })
      .then((html: string) => {
        const extractedLyrics = this.extractLyricsFromHTML(html);
        console.log('Extracted Lyrics:\n', extractedLyrics);
        const lyrics = this.cleanLyrics(extractedLyrics);
        console.log('Cleaned Lyrics:\n', lyrics);
        if (lyrics) {
          this.currentLyrics = lyrics;
          const detectedLanguage = franc(lyrics);
          this.lyricsWarning = detectedLanguage !== 'ron' ? 'Atentie: versurile nu par a fi în limba română. Analiza sentimentelor nu va functiona corect.' : '';
        } else {
          this.lyricsError = 'Could not extract lyrics. Please try viewing on Genius.com';
        }
        this.isLoadingLyrics = false;
      })
      .catch((err) => {
        this.isLoadingLyrics = false;
        this.lyricsError = 'Error fetching lyrics. Please try again or view on Genius.com';
        console.error('Lyrics fetch error:', err);
      });
  }

  private extractLyricsFromHTML(html: string): string {
    try {
      // Create a temporary div to parse HTML
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

      // Genius uses [data-lyrics-container="true"] for lyrics
      const lyricsDivs = doc.querySelectorAll('[data-lyrics-container="true"]');

      if (lyricsDivs.length === 0) {
        return '';
      }

      let allLyrics = '';

      // Extract lyrics while preserving verse structure
      lyricsDivs.forEach((div, index) => {
        const verseText = this.extractTextWithBreaks(div as HTMLElement).trim();
        if (verseText) {
          allLyrics += verseText + '\n\n';
        }
      });

      // Clean up excessive newlines while maintaining verse separation
      return allLyrics.replace(/\n\n\n+/g, '\n\n').trim();
    } catch (error) {
      console.error('Error parsing HTML:', error);
      return '';
    }
  }

  private extractTextWithBreaks(element: HTMLElement): string {
    let text = '';
    element.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = (node.textContent || '').replace(/^\s+/, '');
        text += t;
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        if (el.tagName === 'BR') {
          text += '\n';
        } else {
          text += this.extractTextWithBreaks(el);
        }
      }
    });
    return text;
  }

  private cleanLyrics(lyrics: string): string {
    // First, remove all [ ] lines
    const lines = lyrics.split('\n');
    const filteredLines = lines.filter(line => !/^\s*\[.*\]\s*$/.test(line.trim()));

    // Then clean as before
    const cleanedLines: string[] = [];
    let skipMetadata = true;

    for (const line of filteredLines) {
      const trimmed = line.trim();

      // Skip common Genius metadata patterns at the beginning
      if (skipMetadata) {
        if (/^\d+\s*Contributors/.test(trimmed)) continue;
        if (/^Translations/.test(trimmed)) continue;
        if (/^(English|Romanian|French|etc\.)/.test(trimmed)) continue; // Add more languages if needed
        if (/^.*Lyrics$/.test(trimmed) && trimmed.length < 50) continue; // Skip title lines like "Străzile Lyrics"
        if (trimmed.startsWith('”') && trimmed.includes('single-ul') || trimmed.includes('maxi-single')) continue; // Skip descriptions
        // Once we hit a line that looks like actual lyrics (not metadata), stop skipping
        if (trimmed && !/^\(.*\)$/.test(trimmed)) {
          skipMetadata = false;
        } else {
          continue;
        }
      }
      cleanedLines.push(trimmed.replace(/^\s+/, '')); // Remove leading spaces from each line
    }
    // Join back and clean up excessive whitespace
    return cleanedLines.join('\n').replace(/\n\n\n+/g, '\n\n').trim();
  }

  analyzeSentiments(): void {
    if (!this.currentLyrics) {
      this.lyricsError = 'No lyrics to analyze.';
      return;
    }

    this.isLoadingLyrics = true;
    this.lyricsError = '';

    // Call the backend API
    this.http.post<Array<{line: string, emotion: string, color: string}>>('http://localhost:5000/predict_emotions', { lyrics: this.currentLyrics })
      .subscribe({
        next: (result) => {
          this.analyzedLyrics = result;
          this.isLoadingLyrics = false;
        },
        error: (err) => {
          this.isLoadingLyrics = false;
          this.lyricsError = 'Error analyzing sentiments. Ensure the backend is running.';
          console.error('Analysis error:', err);
        }
      });
  }

  selectHistoryQuery(query: string): void {
    this.searchQuery = query;
  }

  closeLyricsModal(): void {
    this.showLyricsModal = false;
    this.currentLyrics = '';
    this.lyricsError = '';
    this.isLoadingLyrics = false;
    this.lyricsWarning = '';
    this.analyzedLyrics = [];
  }
}
