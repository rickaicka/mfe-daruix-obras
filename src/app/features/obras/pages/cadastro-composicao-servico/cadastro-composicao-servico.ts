import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { HubSessionService } from '@daruix/hub-auth';
import {
  ButtonComponent, DrxDataTableComponent, type DrxTableAction,
  type DrxTableColumn, type DrxTableQuery,
} from '@daruix/hub-ui';
import { EMPTY, Subject, catchError, distinctUntilChanged, finalize, map, startWith, switchMap } from 'rxjs';
import { ObrasService, type CompositionListRow } from '../../services/obras.service';
import { EditorComposicaoServico } from './editor-composicao-servico';

@Component({
  selector: 'app-cadastro-composicao-servico',
  imports: [ButtonComponent, DrxDataTableComponent, EditorComposicaoServico],
  templateUrl: './cadastro-composicao-servico.html',
  styles: [`
    :host { display: block; width: 100%; min-width: 0; }
    .composition-list {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      padding: 16px 24px 32px;
      box-sizing: border-box;
    }
    .composition-list drx-data-table { display: block; min-width: 0; }
    .list-actions { display: flex; justify-content: flex-end;  }
  `],
})
export class CadastroComposicaoServico {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ObrasService);
  private readonly auth = inject(HubSessionService);
  private readonly refresh = new Subject<void>();
  readonly canCreate = computed(() => this.auth.userPermissions().includes('supplies.create'));
  readonly editor = signal<number | 'nova' | null>(null);
  readonly rows = signal<CompositionListRow[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly query = signal<DrxTableQuery | null>(null);
  readonly columns: readonly DrxTableColumn<CompositionListRow>[] = [
    { key: 'code', label: 'Código', value: row => row.code },
    { key: 'name', label: 'Composição', value: row => row.name },
    {
      key: 'origin', label: 'Origem', value: row => row.origin,
      display: row => row.origin === 'LEGACY' ? 'Legado' : 'Hub',
      filterable: true, filter: { type: 'select', options: [
        { value: 'HUB', label: 'Hub' }, { value: 'LEGACY', label: 'Legado' },
      ] },
    },
  ];
  readonly actions: readonly DrxTableAction<CompositionListRow>[] = [
    { id: 'open', label: 'Abrir composição', icon: 'eye' },
  ];

  constructor() {
    this.route.queryParamMap.pipe(
      map(params => {
        const id = Number(params.get('compositionId'));
        if (Number.isSafeInteger(id) && id > 0) return id;
        return params.get('nova') === '1' ? 'nova' as const : null;
      }),
      distinctUntilChanged(),
      switchMap(editor => {
        this.editor.set(editor);
        if (editor !== null) return EMPTY;
        return this.refresh.pipe(startWith(undefined), switchMap(() => {
          const q = this.query();
          this.failed.set(false);
          this.loading.set(true);
          const search = [q?.filters?.['code'], q?.filters?.['name']]
            .map(value => value?.trim()).filter(Boolean).join(' ');
          return this.api.listCompositions(search, q?.page ?? 1, q?.pageSize ?? 20,
            String(q?.filters?.['origin'] ?? '')).pipe(
            catchError(() => {
              this.rows.set([]);
              this.total.set(0);
              this.failed.set(true);
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }));
      }),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(page => {
      this.rows.set(page.results);
      this.total.set(page.count);
    });
  }

  updateQuery(query: DrxTableQuery): void {
    const previous = this.query();
    const changed = query.filters?.['name'] !== previous?.filters?.['name'] ||
      query.filters?.['code'] !== previous?.filters?.['code'] ||
      query.filters?.['origin'] !== previous?.filters?.['origin'] ||
      query.pageSize !== (previous?.pageSize ?? 20);
    this.query.set(changed ? { ...query, page: 1 } : query);
    this.reload();
  }

  reload(): void { this.refresh.next(); }

  open(id: number | 'nova'): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { compositionId: id === 'nova' ? null : id, nova: id === 'nova' ? '1' : null },
      queryParamsHandling: 'merge',
    });
  }
}
