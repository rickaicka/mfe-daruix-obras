import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { ButtonComponent, DrxAutocompleteComponent, type DrxAutocompleteSearch } from '@daruix/hub-ui';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { catchError, map, of, tap } from 'rxjs';
import { QUOTATION_MAP_API } from '../../services/cotacoes.service';
import type { QuotationMap } from '../../models/mapa-cotacao.model';

type Contract = NonNullable<QuotationMap['labor_contracts']>[number];

@Component({
  selector: 'app-contrato-autocomplete',
  standalone: true,
  imports: [FormField, DrxAutocompleteComponent, ButtonComponent],
  template: `
    <drx-autocomplete [label]="'Contrato do ' + pc()" placeholder="Pesquisar número, prestador ou serviço"
      [formField]="fields.contract" [search]="search" [displayWith]="display" [identifyBy]="identify"
      [minimumSearchLength]="0" [pageSize]="8" [clearable]="true" [allowFreeText]="false"
      (selected)="choose($event)" (cleared)="choose(null)" />
    @if (searchError()) {
      <p class="search-error" role="alert">{{ searchError() }}</p>
    } @else if (emptyResult()) {
      <p role="status">Nenhum contrato encontrado para esta pesquisa no {{ pc() }}.</p>
    }
    @if (modal()) {
      <div class="options">
        @if (defaultContract(); as suggested) {
          <drx-button variant="secondary" (click)="choose(suggested)">Usar contrato do mapa: {{ suggested.number }}</drx-button>
        }
        <drx-button variant="secondary" (click)="choose(null)">Deixar sem contrato</drx-button>
      </div>
      @if (decision() !== undefined) {
        <p class="selection" role="status">{{ value() ? 'Novo vínculo: ' + value()?.number : 'Novo vínculo: sem contrato' }}</p>
      }
    }
  `,
  styles: [`
    :host { display: grid; gap: 12px; min-width: 0; text-align: left; font: inherit; }
    p { margin: 0; overflow-wrap: anywhere; }
    drx-autocomplete { display: block; min-width: 0; }
    .search-error { color: var(--drx-color-error, #b91c1c); }
    .options { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .selection { padding: 8px 12px; border-radius: 8px; background: var(--drx-color-surface-muted, #f5f6fa); }
  `],
})
export class ContratoAutocomplete {
  private readonly http = inject(HttpClient);
  private readonly api = inject(QUOTATION_MAP_API).replace(/\/+$/, '');
  readonly mapId = input.required<number>();
  readonly pc = input.required<string>();
  readonly searchError = signal('');
  readonly emptyResult = signal(false);
  readonly contracts = input<readonly Contract[]>();
  readonly initial = input<number | null>(null);
  readonly mapContract = input<number | null>(null);
  readonly modal = input(false);
  readonly picked = output<number | null>();
  readonly decision = signal<number | null | undefined>(undefined);
  readonly model = signal<{ contract: Contract | null }>({ contract: null });
  readonly fields = form(this.model);
  readonly value = computed(() => this.model().contract);
  readonly defaultContract = computed(() => this.contracts()?.find(c => c.id === this.mapContract()));
  readonly display = (c: Contract) => [c.number, c.supplier__name, c.service].filter(Boolean).join(' · ');
  readonly identify = (c: Contract) => c.id;
  readonly search: DrxAutocompleteSearch<Contract> = (term, page, pageSize) => {
    this.searchError.set('');
    this.emptyResult.set(false);
    return this.http.get<{ results: Contract[]; count: number; next: string | null }>(
      `${this.api}/${this.mapId()}/contract-options/`,
      { params: { search: term.trim(), page, page_size: pageSize } },
    ).pipe(
      tap(response => this.emptyResult.set(response.count === 0)),
      map(response => ({ items: response.results, total: response.count, hasMore: !!response.next })),
      catchError((error: HttpErrorResponse) => {
        this.searchError.set(error.status === 404
          ? 'Consulta de contratos indisponível (404). Confira se o BFF foi atualizado.'
          : `Não foi possível consultar os contratos${error.status ? ' (HTTP ' + error.status + ')' : ''}. Tente pesquisar novamente.`);
        return of({ items: [], total: 0, hasMore: false });
      }),
    );
  };

  constructor() {
    effect(() => this.model.set({ contract: this.contracts()?.find(c => c.id === this.initial()) ?? null }));
  }

  choose(contract: Contract | null): void {
    this.model.set({ contract });
    const id = contract?.id ?? null;
    this.decision.set(id);
    this.picked.emit(id);
  }
}
